import {
  collectAllTags,
  createSession,
  elapsedSeconds,
  formatDuration,
  loadKettlesSnapshot,
  sessionState,
  updateSession
} from "../shared/api.js";
import { connectFromActiveKettlesTab } from "../shared/connect.js";
import { getSettings, saveSettings } from "../shared/storage.js";
import { openKettles } from "../shared/chrome-ui.js";
import {
  companionCanEnd,
  companionCanResume,
  companionCanStart,
  companionProjectBlocksStart,
  companionEndPatch,
  companionIdlePending,
  companionIsClassified,
  companionPausePatch,
  companionResumePatch,
  companionStartPayload
} from "../shared/session-actions.js";

const focusPanel = document.querySelector("#focusPanel");
const contextPanel = document.querySelector("#contextPanel");
const actionPanel = document.querySelector("#actionPanel");
const notesPanel = document.querySelector("#notesPanel");
const notesInput = document.querySelector("#notesInput");
const noteStatus = document.querySelector("#noteStatus");
const connectButton = document.querySelector("#connectButton");
const settingsButton = document.querySelector("#settingsButton");
const openProjectButton = document.querySelector("#openProjectButton");
const projectSelect = document.querySelector("#projectSelect");
const tagSelector = document.querySelector("#tagSelector");
const selectedTagCount = document.querySelector("#selectedTagCount");

const EXTENSION_NOTE_ID = "kettles-extension-working-note";

let currentSettings = await getSettings();
let currentSnapshot = null;
let elapsedTimer = null;
let noteSaveTimer = null;

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function projectIsArchived(project) {
  return !!project && (project.archived || project.status === "archived");
}

function liveProjects() {
  return (currentSnapshot?.projects || []).filter((project) => !projectIsArchived(project));
}

function activeProjectId() {
  if (currentSnapshot?.activeProject?.id) return currentSnapshot.activeProject.id;
  const selected = currentSettings.selectedProjectId || projectSelect.value || "";
  const project = (currentSnapshot?.projects || []).find((row) => row.id === selected);
  if (projectIsArchived(project)) return liveProjects()[0]?.id || "";
  return selected;
}

function selectedTags() {
  const sessionTags = currentSnapshot?.activeSession?.selectedTags;
  if (Array.isArray(sessionTags) && sessionTags.length > 0) return sessionTags;
  return currentSettings.selectedTags || [];
}

function setSelectedTags(tags) {
  const nextTags = [...new Set(tags.map((tag) => String(tag).trim()).filter(Boolean))];
  currentSettings = { ...currentSettings, selectedTags: nextTags };
  saveSettings({ selectedTags: nextTags });
  renderTags();
}

function selectedProject() {
  const id = activeProjectId();
  return (currentSnapshot?.projects || []).find((project) => project.id === id) || currentSnapshot?.activeProject || null;
}

function displayTime() {
  const node = document.querySelector("#elapsedTime");
  if (node && currentSnapshot?.activeSession) {
    node.textContent = formatDuration(elapsedSeconds(currentSnapshot.activeSession));
  }
}

function resetElapsedTimer() {
  if (elapsedTimer) window.clearInterval(elapsedTimer);
  elapsedTimer = null;
  if (sessionState(currentSnapshot?.activeSession) === "running") {
    elapsedTimer = window.setInterval(displayTime, 1000);
  }
}

function renderFocus(stateName) {
  const session = currentSnapshot?.activeSession;
  const project = selectedProject();
  const elapsed = session ? formatDuration(elapsedSeconds(session)) : "0m";

  if (!currentSettings.accessToken) {
    focusPanel.className = "focus-panel idle";
    focusPanel.innerHTML = `
      <div class="state-row">
        <p class="state-label"><span class="status-dot empty"></span>Not connected</p>
        <span class="mono">--</span>
      </div>
      <h2 class="task-title">Connect Kettles</h2>
      <p class="task-meta">Open Kettles in a signed-in tab, then connect the extension.</p>
    `;
    return;
  }

  if (!session) {
    focusPanel.className = "focus-panel idle";
    focusPanel.innerHTML = `
      <div class="state-row">
        <p class="state-label"><span class="status-dot empty"></span>No active timer</p>
        <span class="mono">Idle</span>
      </div>
      <h2 class="task-title">Ready for the next block</h2>
      <p class="task-meta">${escapeHtml(project?.name || "Choose a project")} - ${selectedTags().length} selected tag${selectedTags().length === 1 ? "" : "s"}</p>
    `;
    return;
  }

  const running = stateName === "running";
  const label = running ? "Timer running" : stateName === "finishing" ? "Paused for review" : "Paused";
  focusPanel.className = `focus-panel session ${running ? "running" : "paused"}`;
  focusPanel.innerHTML = `
    <div class="state-row">
      <p class="state-label"><span class="status-dot ${running ? "" : "paused"}"></span>${label}</p>
      <span class="mono">${escapeHtml(project?.name || "No project")}</span>
    </div>
    <div class="timer-stage" aria-label="Elapsed time">
      <div class="timer-ring">
        <span id="elapsedTime" class="elapsed-time mono">${elapsed}</span>
      </div>
    </div>
  `;
}

function renderProjects(disabled) {
  const projects = liveProjects();
  const activeId = activeProjectId();
  projectSelect.disabled = disabled || projects.length === 0;
  projectSelect.innerHTML = projects.length
    ? projects.map((project) => `<option value="${escapeHtml(project.id)}"${project.id === activeId ? " selected" : ""}>${escapeHtml(project.name || "Untitled project")}</option>`).join("")
    : `<option value="">No projects found</option>`;
  openProjectButton.disabled = !activeId;
}

function renderTags(disabled = false) {
  const tags = collectAllTags(currentSnapshot?.tasks || [], currentSnapshot?.projects || []);
  const selected = selectedTags();
  selectedTagCount.textContent = String(selected.length);

  tagSelector.innerHTML = tags.length
    ? tags.map((tag) => {
        const isSelected = selected.some((item) => item.toLowerCase() === tag.label.toLowerCase());
        return `<button class="tag-chip ${isSelected ? "selected" : ""}" type="button" data-tag="${escapeHtml(tag.label)}"${disabled ? " disabled" : ""}>${escapeHtml(tag.label)}</button>`;
      }).join("")
    : `<p class="quiet-copy">No existing tags yet.</p>`;
}

function extensionNote(session) {
  return (session?.notes || []).find((note) => note.id === EXTENSION_NOTE_ID);
}

function renderNotes(visible) {
  notesPanel.hidden = !visible;
  if (!visible) return;
  const note = extensionNote(currentSnapshot?.activeSession);
  notesInput.value = note?.text || "";
  noteStatus.textContent = "Saved";
}

function renderActions(stateName) {
  const connected = Boolean(currentSettings.accessToken);
  if (!connected) {
    actionPanel.innerHTML = `<button class="button primary wide" type="button" disabled>Start timer</button>`;
    return;
  }

  if (stateName === "running") {
    const session = currentSnapshot?.activeSession;
    const canEnd = companionCanEnd(session);
    actionPanel.innerHTML = `
      <button id="pauseButton" class="button secondary" type="button">Pause</button>
      <button id="${canEnd ? "endButton" : "reviewButton"}" class="button ${canEnd ? "danger" : "secondary"}" type="button">${canEnd ? "End session" : "Name in Kettles"}</button>
    `;
    document.querySelector("#pauseButton").addEventListener("click", pauseSession);
    if (canEnd) document.querySelector("#endButton").addEventListener("click", endSession);
    else document.querySelector("#reviewButton").addEventListener("click", () => openKettles(currentSettings, "/timer"));
    return;
  }

  if (stateName === "finishing") {
    actionPanel.innerHTML = `<button id="reviewButton" class="button primary wide" type="button">Review in Kettles</button>`;
    document.querySelector("#reviewButton").addEventListener("click", () => openKettles(currentSettings, "/timer"));
    return;
  }

  if (stateName === "paused") {
    const session = currentSnapshot?.activeSession;
    const idlePending = companionIdlePending(session);
    const canResume = companionCanResume(session);
    const canEnd = companionCanEnd(session);
    const blockedLabel = idlePending ? "Open Kettles" : companionIsClassified(session) ? "Open Kettles" : "Name in Kettles";
    actionPanel.innerHTML = `
      <button id="resumeButton" class="button primary" type="button"${canResume ? "" : " disabled"}>${idlePending ? "Resolve idle in Kettles" : "Resume"}</button>
      <button id="${canEnd ? "endButton" : "reviewButton"}" class="button ${canEnd ? "danger" : "secondary"}" type="button">${canEnd ? "End session" : blockedLabel}</button>
    `;
    if (canResume) document.querySelector("#resumeButton").addEventListener("click", resumeSession);
    if (canEnd) document.querySelector("#endButton").addEventListener("click", endSession);
    else document.querySelector("#reviewButton").addEventListener("click", () => openKettles(currentSettings, "/timer"));
    return;
  }

  const canStart = companionCanStart(activeProjectId());
  actionPanel.innerHTML = `<button id="startButton" class="button primary wide" type="button"${canStart ? "" : " disabled"}>Start timer</button>`;
  if (canStart) document.querySelector("#startButton").addEventListener("click", startTimer);
}

function render() {
  const stateName = sessionState(currentSnapshot?.activeSession);
  const active = ["running", "paused", "finishing"].includes(stateName);
  renderFocus(stateName);
  renderProjects(active);
  renderTags(active);
  renderNotes(active);
  renderActions(stateName);
  resetElapsedTimer();
}

async function refresh() {
  currentSettings = await getSettings();
  if (!currentSettings.accessToken) {
    currentSnapshot = null;
    render();
    return;
  }

  try {
    currentSnapshot = await loadKettlesSnapshot(currentSettings);
    const firstLive = (currentSnapshot.projects || []).find((project) => !project.archived && project.status !== "archived");
    if (!currentSettings.selectedProjectId && firstLive?.id && !currentSnapshot.activeProject?.id) {
      currentSettings = await saveSettings({ selectedProjectId: firstLive.id });
    }
    render();
  } catch (error) {
    currentSnapshot = null;
    focusPanel.className = "focus-panel idle";
    focusPanel.innerHTML = `
      <div class="state-row">
        <p class="state-label"><span class="status-dot empty"></span>Connection issue</p>
        <span class="mono">--</span>
      </div>
      <h2 class="task-title">Reconnect Kettles</h2>
      <p class="task-meta">${escapeHtml(error?.message || "Could not reach Kettles.")}</p>
    `;
    renderProjects(true);
    renderTags(true);
    renderNotes(false);
    renderActions("idle");
  }
}

async function runTimerAction(action) {
  try {
    await action();
    await refresh();
  } catch (error) {
    focusPanel.className = "focus-panel idle";
    focusPanel.innerHTML = `
      <div class="state-row">
        <p class="state-label"><span class="status-dot empty"></span>Could not update the timer</p>
        <span class="mono">--</span>
      </div>
      <h2 class="task-title">Timer unchanged</h2>
      <p class="task-meta">${escapeHtml(error?.message || "Kettles refused the timer change.")}</p>
    `;
  }
}

async function startTimer() {
  const projectId = activeProjectId();
  if (!companionCanStart(projectId)) return;
  await runTimerAction(async () => {
    currentSnapshot = await loadKettlesSnapshot(currentSettings);
    if (currentSnapshot.activeSession) return;
    const project = (currentSnapshot.projects || []).find((row) => row.id === projectId);
    if (companionProjectBlocksStart(project)) {
      throw new Error("That project is archived.");
    }
    await createSession(currentSettings, companionStartPayload({
      projectId,
      billable: project?.billable ?? false,
      selectedTags: selectedTags()
    }));
  });
}

async function freshActiveSession() {
  currentSnapshot = await loadKettlesSnapshot(currentSettings);
  return currentSnapshot?.activeSession ?? null;
}

async function flushWorkingNoteNow() {
  if (noteSaveTimer) {
    window.clearTimeout(noteSaveTimer);
    noteSaveTimer = null;
  }
  if (notesPanel.hidden) return;
  await saveWorkingNote();
}

async function pauseSession() {
  await runTimerAction(async () => {
    const session = await freshActiveSession();
    if (!session || sessionState(session) !== "running") return;
    await flushWorkingNoteNow();
    await updateSession(currentSettings, session.id, companionPausePatch(session));
  });
}

async function resumeSession() {
  await runTimerAction(async () => {
    const session = await freshActiveSession();
    if (!companionCanResume(session)) return;
    await flushWorkingNoteNow();
    await updateSession(currentSettings, session.id, companionResumePatch(session));
  });
}

async function endSession() {
  await runTimerAction(async () => {
    const session = await freshActiveSession();
    if (!companionCanEnd(session)) return;
    await flushWorkingNoteNow();
    await updateSession(currentSettings, session.id, companionEndPatch(session));
  });
}

async function saveWorkingNote() {
  const session = await freshActiveSession();
  if (!session) return;
  noteStatus.textContent = "Saving";
  const text = notesInput.value.trim();
  const notes = (session.notes || []).filter((note) => note.id !== EXTENSION_NOTE_ID);
  if (text) {
    notes.push({
      id: EXTENSION_NOTE_ID,
      timestamp: elapsedSeconds(session),
      text
    });
  }
  try {
    const updated = await updateSession(currentSettings, session.id, { notes });
    currentSnapshot.activeSession = { ...session, ...updated, notes };
    noteStatus.textContent = "Saved";
  } catch {
    noteStatus.textContent = "Not saved";
  }
}

connectButton.addEventListener("click", async () => {
  connectButton.disabled = true;
  try {
    const connection = await connectFromActiveKettlesTab();
    currentSettings = await saveSettings({
      accessToken: connection.accessToken,
      supabaseUrl: connection.supabaseUrl,
      functionsBaseUrl: `${connection.supabaseUrl}/functions/v1`,
      appOrigin: connection.appOrigin
    });
    await refresh();
  } catch (error) {
    currentSnapshot = null;
    focusPanel.className = "focus-panel idle";
    focusPanel.innerHTML = `
      <div class="state-row">
        <p class="state-label"><span class="status-dot empty"></span>Not connected</p>
        <span class="mono">--</span>
      </div>
      <h2 class="task-title">Connect Kettles</h2>
      <p class="task-meta">${escapeHtml(error?.message || "Connection failed.")}</p>
    `;
  } finally {
    connectButton.disabled = false;
  }
});

projectSelect.addEventListener("change", async () => {
  currentSettings = await saveSettings({ selectedProjectId: projectSelect.value });
  render();
});

tagSelector.addEventListener("click", (event) => {
  const button = event.target.closest("[data-tag]");
  if (!button || button.disabled) return;
  const tag = button.dataset.tag;
  const selected = selectedTags();
  const exists = selected.some((item) => item.toLowerCase() === tag.toLowerCase());
  setSelectedTags(exists ? selected.filter((item) => item.toLowerCase() !== tag.toLowerCase()) : [...selected, tag]);
});

function flushWorkingNote() {
  if (noteSaveTimer) {
    window.clearTimeout(noteSaveTimer);
    noteSaveTimer = null;
  }
  if (notesPanel.hidden) return;
  void saveWorkingNote();
}

notesInput.addEventListener("input", () => {
  noteStatus.textContent = "Saving";
  if (noteSaveTimer) window.clearTimeout(noteSaveTimer);
  noteSaveTimer = window.setTimeout(saveWorkingNote, 650);
});
notesInput.addEventListener("blur", flushWorkingNote);
window.addEventListener("pagehide", flushWorkingNote);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") flushWorkingNote();
});

openProjectButton.addEventListener("click", () => {
  const id = activeProjectId();
  openKettles(currentSettings, id ? `/projects/view?id=${id}` : "/projects");
});
settingsButton.addEventListener("click", () => chrome.runtime.openOptionsPage());

refresh();
