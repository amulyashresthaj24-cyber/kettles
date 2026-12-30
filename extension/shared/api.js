import { getFunctionsBaseUrl, isConfigured } from "./config.js";
import { companionElapsedSeconds, companionIsActiveSession, companionSessionState } from "./session-actions.js";

export class KettlesApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = "KettlesApiError";
    this.status = status;
  }
}

async function edgeFunction(settings, path, options = {}) {
  if (!isConfigured(settings)) {
    throw new KettlesApiError("Connect your Kettles account first.", 401);
  }

  const response = await fetch(`${getFunctionsBaseUrl(settings)}/${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.accessToken}`,
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    let message = `Kettles request failed (${response.status}).`;
    try {
      const body = await response.json();
      message = body.error || body.message || message;
    } catch {
      // Keep the default message for non-JSON responses.
    }
    throw new KettlesApiError(message, response.status);
  }

  return response.json();
}

export async function updateTask(settings, taskId, patch) {
  return edgeFunction(settings, `tasks/${taskId}`, {
    method: "PUT",
    body: JSON.stringify(patch)
  });
}

export async function createSession(settings, payload) {
  return edgeFunction(settings, "sessions", {
    method: "POST",
    body: JSON.stringify(payload)
  });
}

export async function updateSession(settings, sessionId, patch) {
  return edgeFunction(settings, `sessions/${sessionId}`, {
    method: "PUT",
    body: JSON.stringify(patch)
  });
}

async function loadOptionalById(settings, collection, id) {
  if (!id) return null;
  try {
    return await edgeFunction(settings, `${collection}/${id}`);
  } catch (error) {
    // A deleted or malformed id should not fail the reminder. The check can
    // still name the session without that task or project.
    if (error?.status === 404 || error?.status === 400) return null;
    throw error;
  }
}

function snapshotFromParts(tasks, projects, sessions) {
  const activeSession = sessions.find((session) => companionIsActiveSession(session)) || null;
  const activeTask = activeSession ? tasks.find((task) => task.id === activeSession.taskId) || null : null;
  const activeProject = activeSession
    ? projects.find((project) => project.id === activeSession.projectId) || null
    : null;
  return {
    tasks,
    projects,
    sessions,
    activeSession,
    activeTask,
    activeProject
  };
}

export async function loadKettlesSnapshot(settings) {
  // The popup needs the task and project lists to start a timer and to list
  // tags. It only needs the open timer, not every logged session.
  const [tasksResult, projectsResult, sessionsResult] = await Promise.all([
    edgeFunction(settings, "tasks"),
    edgeFunction(settings, "projects"),
    edgeFunction(settings, "sessions?active=true")
  ]);

  return snapshotFromParts(
    tasksResult.tasks || [],
    projectsResult.projects || [],
    sessionsResult.sessions || []
  );
}

export async function loadKettlesReminderSnapshot(settings) {
  // A reminder check only needs the open timer, plus that timer's task and
  // project. Downloading every task and project made each tick grow with the
  // workspace.
  const sessionsResult = await edgeFunction(settings, "sessions?active=true");
  const sessions = sessionsResult.sessions || [];
  const activeSession = sessions.find((session) => companionIsActiveSession(session)) || null;
  if (!activeSession) {
    return snapshotFromParts([], [], sessions);
  }

  const [activeTask, activeProject] = await Promise.all([
    loadOptionalById(settings, "tasks", activeSession.taskId),
    loadOptionalById(settings, "projects", activeSession.projectId)
  ]);

  return snapshotFromParts(
    activeTask ? [activeTask] : [],
    activeProject ? [activeProject] : [],
    sessions
  );
}

export function elapsedSeconds(session) {
  return companionElapsedSeconds(session);
}

export function sessionState(session) {
  return companionSessionState(session);
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours}h ${String(minutes).padStart(2, "0")}m`;
  return `${minutes}m`;
}

export function collectAllTags(tasks = [], projects = []) {
  const tagMap = new Map();
  const addTag = (tag, source) => {
    const trimmed = String(tag || "").trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    const current = tagMap.get(key) || { label: trimmed, tasks: 0, projects: 0 };
    current[source] += 1;
    tagMap.set(key, current);
  };

  tasks.forEach((task) => (task.tags || []).forEach((tag) => addTag(tag, "tasks")));
  projects.forEach((project) => (project.tags || []).forEach((tag) => addTag(tag, "projects")));

  return [...tagMap.values()].sort((a, b) => {
    const countDiff = (b.tasks + b.projects) - (a.tasks + a.projects);
    return countDiff || a.label.localeCompare(b.label);
  });
}
