/** The timer: session lifecycle, idle recovery, agent runs, manual entries. */

import { appendSegment, closeSegment, draftFromRun, openSegment } from "../../agent-runs";
import { isAgentTrackingEnabled, isExpiredDraft } from "../../draft-sessions";
import { uid } from "../../format";
import { describeIdleResolution, isResolvable, resolveIdleRecovery as resolveIdleRecoveryPatch } from "../../idle-recovery";
import { parseBilledThrough, shouldAdvanceBilledThrough } from "../../billed";
import { TIMELINE_VERSION, durationAtIdleStart, hasTruthfulTimeline, idleStartedAt } from "../../session-timeline";
import { notesAfterStartShift } from "../../timer-adjust";
import { clearSessionNoteDraft, readSessionNoteDraft } from "../../session-note-draft";
import { isProjectArchived } from "../../projects-list";
import type { IdleRecovery, IdleRecoveryAction, Project, Session, Task } from "../../types";
import { elapsedFor, isClassifiedSession, isOpenTimer, isRemoteId, normalizeSession, reconcileOpenTimers } from "../model";
import type { GetState, SetState, State } from "../types";
import { adoptServerSessionId, applySessionPatch, handleSessionApiError, persistSessionPatch, resolveSessionId, rollbackSessionPatch, serialWrite, settleWrites, writeEntity } from "../writes";
import { getSyncEngine } from "../../sync-engine";
import { api } from "../../supabase";
import { isOnline } from "../../desktop";

function idleBlocksTimer(session: Session): boolean {
  return isResolvable(normalizeSession(session).pendingIdleRecovery);
}

function pendingSessionNote(): string {
  return readSessionNoteDraft().trim();
}

/** Pet and tray closes never see the timer page's unsaved note field. */
async function savePendingSessionNote(get: GetState): Promise<boolean> {
  const text = pendingSessionNote();
  if (!text) return true;
  const saved = await get().addSessionNote(text);
  if (saved) clearSessionNoteDraft();
  return saved;
}

/** Companion drafts carry tags before they have a task. Put those tags on the task. */
async function applyCompanionTags(
  taskId: string,
  session: Session,
  get: GetState
): Promise<void> {
  const extra = (session.selectedTags ?? []).map((tag) => tag.trim()).filter(Boolean);
  if (!taskId || extra.length === 0) return;
  const task = get().tasks.find((row) => row.id === taskId);
  if (!task) return;
  const tags = [...(task.tags ?? [])];
  let changed = false;
  for (const tag of extra) {
    if (tags.some((item) => item.toLowerCase() === tag.toLowerCase())) continue;
    tags.push(tag);
    changed = true;
  }
  if (!changed) return;
  try {
    await get().updateTask(taskId, { tags });
  } catch {
    // The hours are already classified. A refused tag write rolls the task
    // back and surfaces through the store error.
  }
}

function localOpenTimerBlocksStart(get: GetState): boolean {
  return isClosingSession() || !!get().activeSessionId || get().sessions.some(isOpenTimer);
}

function archivedProjectBlocksStart(projectId: string | null | undefined, get: GetState, set: SetState): boolean {
  if (!projectId) return false;
  const project = get().projects.find((row) => row.id === projectId);
  if (!project || !isProjectArchived(project)) return false;
  set({ error: "That project is archived." });
  return true;
}

function dropLocalStart(localId: string, get: GetState, set: SetState) {
  set({
    sessions: get().sessions.filter((session) => session.id !== localId),
    activeSessionId: get().activeSessionId === localId ? null : get().activeSessionId,
  });
}

/**
 * The local ledger can miss a timer started in the companion extension or on
 * another device. The new clock is already on screen; if the server already
 * has one open, take the local start back down and keep the server timer.
 */
async function adoptRemoteOpenTimers(get: GetState, set: SetState): Promise<boolean> {
  if (!isOnline()) return true;
  try {
    try {
      await getSyncEngine().flush();
    } catch {
      // A failed flush still leaves the remote open-timer read in place.
    }
    await settleWrites("sessions");
    const listed = await api.sessions.list({ active: true });
    const remoteOpen = (listed.sessions ?? []).map((session) => normalizeSession(session)).filter(isOpenTimer);
    if (remoteOpen.length === 0) return true;
    const byId = new Map(get().sessions.map((session) => [session.id, session]));
    for (const row of remoteOpen) {
      byId.set(row.id, normalizeSession({ ...byId.get(row.id), ...row }));
    }
    const reconciled = reconcileOpenTimers(Array.from(byId.values()), get().activeSessionId);
    set({
      sessions: reconciled.sessions,
      activeSessionId: reconciled.activeSessionId,
    });
    return true;
  } catch {
    // Online, but the open-timer check failed. Opening the draft could leave two clocks.
    return false;
  }
}

async function remoteOpenTimerBlocksStart(localId: string, get: GetState, set: SetState): Promise<boolean> {
  if (!isOnline()) return false;
  try {
    try {
      await getSyncEngine().flush();
    } catch {
      // A failed flush still leaves the remote open-timer read in place.
    }
    await settleWrites("sessions");
    const listed = await api.sessions.list({ active: true });
    const remoteOpen = (listed.sessions ?? [])
      .map((session) => normalizeSession(session))
      .filter((session) => isOpenTimer(session) && session.id !== localId);
    if (remoteOpen.length === 0) return false;
    dropLocalStart(localId, get, set);
    const byId = new Map(get().sessions.map((session) => [session.id, session]));
    for (const row of remoteOpen) {
      byId.set(row.id, normalizeSession({ ...byId.get(row.id), ...row }));
    }
    const reconciled = reconcileOpenTimers(Array.from(byId.values()), get().activeSessionId);
    set({
      sessions: reconciled.sessions,
      activeSessionId: reconciled.activeSessionId,
    });
    return true;
  } catch {
    // Online, but the open-timer check failed. Keeping the new clock could leave two.
    dropLocalStart(localId, get, set);
    return true;
  }
}

/**
 * Confirm, stop, and save-as-draft close the timer on screen before the write
 * lands. Starting another timer in that window used to leave two open clocks
 * if the close was then refused.
 */
let sessionCloseDepth = 0;

export function isClosingSession() {
  return sessionCloseDepth > 0;
}

function beginSessionClose() {
  sessionCloseDepth += 1;
}

function endSessionClose() {
  sessionCloseDepth = Math.max(0, sessionCloseDepth - 1);
}

/**
 * When a closed timer actually stopped. A pause already stamped `frozenAt`.
 * Legacy rows that were confirmed long after the pause get their end pulled
 * back to the logged duration. Version 2 rows keep a truthful start, so a
 * wall-clock span longer than the duration is the break, not a late confirm.
 */
function closedEndedAt(session: Session, durationSeconds: number): number {
  const rawEndedAt = session.frozenAt ?? Date.now();
  if (hasTruthfulTimeline(session)) return rawEndedAt;
  const wallSec = Math.max(0, Math.round((rawEndedAt - session.startedAt) / 1000));
  if (wallSec > durationSeconds + 45) {
    return Math.max(session.startedAt + 1000, session.startedAt + durationSeconds * 1000);
  }
  return rawEndedAt;
}

/**
 * A manual log can create its task and then fail to store the hours. Retrying
 * used to create the task again. Remember the task until the hours land.
 */
const pendingManualTasks = new Map<string, string>();

function manualTaskKey(projectId: string, title: string) {
  return `${projectId}\0${title}`;
}

function reusedManualTask(get: GetState, projectId: string, title: string): string | null {
  const key = manualTaskKey(projectId, title);
  const remembered = pendingManualTasks.get(key);
  if (!remembered) return null;
  const resolved = getSyncEngine().resolveId("tasks", remembered);
  const task = get().tasks.find((row) => row.id === remembered || row.id === resolved);
  if (!task) {
    pendingManualTasks.delete(key);
    return null;
  }
  return task.id;
}

async function taskForManualLog(
  get: GetState,
  projectId: string,
  title: string
): Promise<string> {
  const reused = reusedManualTask(get, projectId, title);
  if (reused) return reused;
  const task = await get().addTask({
    title,
    projectId: projectId || null,
    urgency: "normal",
  });
  pendingManualTasks.set(manualTaskKey(projectId, title), task.id);
  return task.id;
}

function forgetManualTask(projectId: string, title: string) {
  pendingManualTasks.delete(manualTaskKey(projectId, title));
}

/** Drop remembered manual-log tasks. Sign-out must not reuse them. */
export function clearPendingManualTasks() {
  pendingManualTasks.clear();
  classifyDraftWrite = null;
}

/**
 * Classify writes the task onto the timer, then waits for the server. Finish
 * and confirm used to read that local task and bank the hours while the
 * classify write was still on the wire. A refused classify then rolled the
 * task back off a session the confirm had already closed.
 */
let classifyDraftWrite: Promise<boolean> | null = null;

function waitForDraftClassify() {
  return classifyDraftWrite;
}

export type SessionsSlice = Pick<
  State,
  | "startSession"
  | "startDraftSession"
  | "beginAgentRun"
  | "endAgentRun"
  | "pauseSessionForIdle"
  | "markIdleReturn"
  | "resolveIdleRecovery"
  | "pauseSession"
  | "markCompletionAlarm"
  | "dismissCompletionAlarm"
  | "extendSession"
  | "resumeSession"
  | "finishSession"
  | "resumeFromFinishing"
  | "confirmSession"
  | "saveSessionAsDraft"
  | "reviewDraftSession"
  | "discardSession"
  | "deleteDraftSession"
  | "pruneExpiredDrafts"
  | "classifyDraftSession"
  | "addSessionNote"
  | "updateSessionNote"
  | "deleteSessionNote"
  | "stopSession"
  | "adjustSessionDuration"
  | "addManualSession"
  | "updateManualSession"
  | "markSessionsBilledThrough"
>;

async function confirmSessionNow(
  id: string,
  session: Session,
  normalized: Session,
  adjustedSeconds: number | undefined,
  bounds: { startedAt: number; endedAt: number } | undefined,
  set: SetState,
  get: GetState
) {
  let durationSeconds = Math.max(0, adjustedSeconds ?? normalized.durationSeconds);
  // Prefer freeze/pause time. Legacy rows confirmed long after a pause still
  // get their end pulled back; version 2 rows keep the pause itself.
  let startedAt = normalized.startedAt;
  let endedAt = closedEndedAt(normalized, durationSeconds);
  let notes = normalized.notes;
  const adjusted =
    bounds &&
    Number.isFinite(bounds.startedAt) &&
    Number.isFinite(bounds.endedAt) &&
    bounds.endedAt > bounds.startedAt;
  if (adjusted && bounds) {
    startedAt = bounds.startedAt;
    endedAt = bounds.endedAt;
    notes = notesAfterStartShift(normalized.notes, normalized.startedAt, startedAt);
    const wallSeconds = Math.max(0, Math.round((endedAt - startedAt) / 1000));
    durationSeconds = Math.min(durationSeconds, wallSeconds);
  }
  const patch = {
    state: "confirmed" as const,
    paused: true,
    startedAt,
    endedAt,
    durationSeconds,
    isDraft: false,
    frozenAt: null,
    updatedAt: Date.now(),
    unacked: true as const,
    ...(adjusted ? { notes } : {}),
  };

  // Banked on screen at once; the write follows in the session lane.
  const updated: Session = { ...normalized, ...patch, frozenAt: undefined };
  set({
    sessions: get().sessions.map((s) => (s.id === id ? updated : s)),
    activeSessionId: null,
    error: null,
  });

  try {
    // A local row is created now. If its create is already queued (timer
    // started offline), writeEntity replaces that create instead of making
    // the row twice. Confirming is the moment the work is banked, so a dead
    // network queues it rather than failing. Local-vs-remote is decided in
    // the lane: a create still in flight may have minted the id by then.
    const remote = await serialWrite("sessions", () => {
      const target = resolveSessionId(id);
      return isRemoteId(target)
        ? writeEntity<Session>("sessions", "update", target, patch as Record<string, unknown>)
        : writeEntity<Session>("sessions", "create", target, { ...updated, id: undefined });
    });
    if (!remote) {
      const queued = get().sessions.find((s) => s.id === resolveSessionId(id)) ?? updated;
      if (get().preferences?.gameModeEnabled) {
        void get().awardSessionConfirmation(queued, false);
      }
      return queued;
    }
    const banked = normalizeSession({
      ...remote,
      state: "confirmed",
      paused: true,
      isDraft: false,
      startedAt: typeof remote.startedAt === "number" ? remote.startedAt : startedAt,
      endedAt: typeof remote.endedAt === "number" ? remote.endedAt : endedAt,
      durationSeconds: typeof remote.durationSeconds === "number" ? remote.durationSeconds : durationSeconds,
      notes: Array.isArray(remote.notes) && remote.notes.length ? remote.notes : notes,
      frozenAt: undefined,
    });
    delete banked.unacked;
    const targetId = resolveSessionId(id);
    set({
      sessions: get()
        .sessions.filter((s) => s.id !== banked.id || s.id === id || s.id === targetId)
        .map((s) => (s.id === id || s.id === targetId ? banked : s)),
    });
    if (get().preferences?.gameModeEnabled) {
      void get().awardSessionConfirmation(banked, false);
    }
    return banked;
  } catch (error) {
    // Refused: reopen the timer exactly as it was, unless it moved on.
    const targetId = resolveSessionId(id);
    set({
      sessions: get().sessions.map((s) =>
        (s.id === id || s.id === targetId) && s.state === "confirmed" && s.endedAt === updated.endedAt
          ? session
          : s
      ),
      ...(get().activeSessionId === null ? { activeSessionId: session.id } : {}),
    });
    handleSessionApiError(targetId, error, "Failed to confirm session", set, get);
    return null;
  }
}

async function stopSessionNow(
  id: string,
  session: Session,
  normalized: Session,
  set: SetState,
  get: GetState
) {
  const final = elapsedFor(normalized);

  const patch = {
    durationSeconds: final,
    endedAt: closedEndedAt(normalized, final),
    paused: true,
    state: "confirmed" as const,
    isDraft: false,
    frozenAt: null,
    updatedAt: Date.now(),
    unacked: true as const,
  };

  // Local-only and offline rows still have to be closed locally, or the row
  // stays "running" with no endedAt and gets re-adopted as active on reload.
  // Closed on screen now; the write follows in the session lane.
  const updated = normalizeSession({ ...normalized, ...patch, frozenAt: undefined });
  set({
    sessions: get().sessions.map((s) => (s.id === id ? updated : s)),
    activeSessionId: null,
    error: null,
  });

  try {
    // Same create-on-close path as confirmSession: a local draft has no
    // server row yet, and an update against that id is skipped.
    const remote = await serialWrite("sessions", () => {
      const target = resolveSessionId(id);
      if (isRemoteId(target)) {
        return writeEntity<Session>("sessions", "update", target, patch as Record<string, unknown>);
      }
      // An unclassified draft is not banked. A leftover local row that never
      // reached the server stays here. A classified session whose task was
      // deleted still has to be created on the server.
      if (!isClassifiedSession(normalized) && (normalized.isDraft || normalized.state === "draft")) {
        return Promise.resolve(null);
      }
      return writeEntity<Session>("sessions", "create", target, { ...updated, id: undefined });
    });
    if (!remote) {
      if (get().preferences?.gameModeEnabled) {
        void get().awardSessionConfirmation(updated, false);
      }
      return updated;
    }
    const stopped = normalizeSession({
      ...remote,
      frozenAt: undefined,
      notes: normalized.notes,
    });
    delete stopped.unacked;
    const targetId = resolveSessionId(id);
    set({
      sessions: get().sessions.map((s) => (s.id === id || s.id === targetId ? stopped : s)),
    });
    if (get().preferences?.gameModeEnabled) {
      void get().awardSessionConfirmation(stopped, false);
    }
    return stopped;
  } catch (error) {
    // Refused: put the timer back the way it was, unless it moved on.
    const targetId = resolveSessionId(id);
    set({
      sessions: get().sessions.map((s) =>
        (s.id === id || s.id === targetId) && s.state === "confirmed" && s.endedAt === updated.endedAt
          ? session
          : s
      ),
      ...(get().activeSessionId === null ? { activeSessionId: session.id } : {}),
      error: error instanceof Error ? error.message : "Failed to stop session",
    });
    return null;
  }
}

async function deleteSessionRecord(
  id: string,
  set: SetState,
  get: GetState,
  errorLabel: string
) {
  const session = get().sessions.find((s) => s.id === id || s.id === resolveSessionId(id));
  const previousSessions = get().sessions;
  const previousActive = get().activeSessionId;
  const previousIdle = get().pendingIdleRecoverySessionId;
  const wasActive =
    previousActive === id || (!!previousActive && resolveSessionId(previousActive) === resolveSessionId(id));
  const idleGone =
    !!previousIdle &&
    (previousIdle === id || resolveSessionId(previousIdle) === id || resolveSessionId(id) === previousIdle);
  set({
    sessions: previousSessions.filter((s) => s.id !== id && s.id !== resolveSessionId(id)),
    activeSessionId: wasActive ? null : previousActive,
    ...(idleGone ? { pendingIdleRecoverySessionId: null } : {}),
  });
  if (!session) return;
  // A timer started offline has its create queued; the delete cancels it.
  // Without that the create replays on reconnect and the timer comes back.
  // In the session lane, so a create still in flight lands first and the
  // delete goes out under the id it minted.
  set({ error: null });
  try {
    await serialWrite("sessions", () => writeEntity("sessions", "delete", resolveSessionId(id), {}));
  } catch (error) {
    // A network miss is queued inside writeEntity and does not throw. A refusal
    // means the server still has the row, so put it back on screen.
    set({
      sessions: previousSessions,
      activeSessionId: previousActive,
      pendingIdleRecoverySessionId: previousIdle,
      error: error instanceof Error ? error.message : errorLabel,
    });
  }
}

export const createSessionsSlice = (set: SetState, get: GetState): SessionsSlice => ({
  startSession: async (taskId, billable, estimateMinutes) => {
    if (localOpenTimerBlocksStart(get)) return null;
    const task = get().tasks.find((t) => t.id === taskId);
    if (!task) return null;
    if (archivedProjectBlocksStart(task.projectId, get, set)) return null;
    
    const project = get().projects.find((p) => p.id === task.projectId);

    const payload = {
      taskId,
      projectId: task.projectId,
      billable: billable ?? project?.billable ?? false,
      startedAt: Date.now(),
      durationSeconds: 0,
      paused: false,
      state: "running" as const,
      isDraft: false,
      notes: [],
      timelineVersion: TIMELINE_VERSION,
    };

    // The timer runs from the click, not from the server's answer. Offline it
    // runs too: the create queues and replays on reconnect like every write.
    const local = {
      ...normalizeSession({ ...payload, projectId: payload.projectId ?? "", id: uid() }),
      estimateMinutes: estimateMinutes ?? task.estimateMinutes,
    };
    set({
      sessions: [...get().sessions, local],
      activeSessionId: local.id,
      error: null,
    });
    clearSessionNoteDraft();

    if (await remoteOpenTimerBlocksStart(local.id, get, set)) return null;

    const current = get().sessions.find((session) => session.id === local.id);
    // Discard, confirm, or stop can land while the open-timer check is in flight.
    if (!current) return null;
    if (!isOpenTimer(current) || current.state === "finishing") {
      return current;
    }
    let created: Session | null;
    try {
      created = await serialWrite("sessions", () =>
        writeEntity<Session>("sessions", "create", local.id, {
          ...payload,
          paused: current.paused,
          state: current.state,
          durationSeconds: current.durationSeconds,
          frozenAt: current.frozenAt,
          resumedAt: current.resumedAt,
        })
      );
    } catch (error) {
      // The server refused the timer outright. Take it back off the screen.
      set({
        sessions: get().sessions.filter((s) => s.id !== local.id),
        activeSessionId: get().activeSessionId === local.id ? null : get().activeSessionId,
        error: error instanceof Error ? error.message : "Failed to start session",
      });
      return null;
    }
    if (created) adoptServerSessionId(local.id, created, set, get);

    // Auto-update task status to doing if it was todo. Its failure is reported
    // by setTaskStatus and must not undo a timer that is already running.
    if (task.status === "todo") {
      try {
        await get().setTaskStatus(taskId, "doing");
      } catch {
        // A refused status write rolls the task back to todo while the timer
        // keeps running. One retry covers a transient refusal; the timer stays.
        await get().setTaskStatus(taskId, "doing").catch(() => undefined);
      }
    }

    return get().sessions.find((s) => s.id === resolveSessionId(local.id)) ?? local;
  },

  startDraftSession: async (projectId = "", billable = false, estimateMinutes) => {
    if (localOpenTimerBlocksStart(get)) return null;
    if (archivedProjectBlocksStart(projectId, get, set)) return null;
    // The companion and other devices only see server rows. A draft that stays
    // on this device used to let the extension start a second open timer.
    const payload = {
      taskId: "",
      projectId,
      billable,
      startedAt: Date.now(),
      durationSeconds: 0,
      paused: false,
      state: "running" as const,
      isDraft: true,
      notes: [] as Session["notes"],
      timelineVersion: TIMELINE_VERSION,
    };
    const local = {
      ...normalizeSession({ ...payload, projectId: payload.projectId ?? "", id: uid() }),
      estimateMinutes,
    };
    set({
      sessions: [...get().sessions, local],
      activeSessionId: local.id,
      error: null,
    });
    clearSessionNoteDraft();
    if (await remoteOpenTimerBlocksStart(local.id, get, set)) return null;
    const current = get().sessions.find((session) => session.id === local.id);
    // Discard, confirm, or stop can land while the open-timer check is in flight.
    if (!current) return null;
    if (!isOpenTimer(current) || current.state === "finishing") {
      return current;
    }
    let created: Session | null;
    try {
      created = await serialWrite("sessions", () =>
        writeEntity<Session>("sessions", "create", local.id, {
          ...payload,
          startedAt: current.startedAt,
          paused: current.paused,
          state: current.state,
          durationSeconds: current.durationSeconds,
          frozenAt: current.frozenAt,
          resumedAt: current.resumedAt,
        })
      );
    } catch (error) {
      // The server refused the timer outright. Take it back off the screen.
      set({
        sessions: get().sessions.filter((s) => s.id !== local.id),
        activeSessionId: get().activeSessionId === local.id ? null : get().activeSessionId,
        error: error instanceof Error ? error.message : "Failed to start session",
      });
      return null;
    }
    if (created) adoptServerSessionId(local.id, created, set, get);
    return get().sessions.find((s) => s.id === resolveSessionId(local.id)) ?? local;
  },

  beginAgentRun: (run) => {
    if (!run.runId || !run.agent) return;
    const now = Date.now();
    // Duplicate start with same runId renews the open segment, no second row.
    const existing = get().agentRuns[run.runId];
    const opened = existing
      ? {
          ...existing,
          agent: run.agent || existing.agent,
          label: run.label ?? existing.label,
          status: "running" as const,
        }
      : openSegment(run, now);
    set({
      agentRuns: { ...get().agentRuns, [run.runId]: opened },
    });
  },

  endAgentRun: (runId, status) => {
    if (!runId) return;
    const live = get().agentRuns[runId];
    if (!live) return;

    const now = Date.now();
    const closed = closeSegment(live, status, now);

    const { [runId]: _removed, ...rest } = get().agentRuns;
    set({ agentRuns: rest });

    // Tracking off still closes the live run so idle leases can end, but the
    // ledger does not record the stretch or open an agent draft.
    if (!isAgentTrackingEnabled(get().preferences)) return;

    const activeId = get().activeSessionId;
    const active = activeId
      ? get().sessions.find((s) => s.id === activeId)
      : undefined;
    const activeState = active ? normalizeSession(active).state : null;
    const attachToSession =
      !!active &&
      !!activeId &&
      (activeState === "running" ||
        activeState === "paused" ||
        activeState === "finishing");

    if (attachToSession && active && activeId) {
      const agentSegments = appendSegment(active.agentSegments, closed);
      const patch: Partial<Session> = {
        agentSegments,
        updatedAt: now,
        unacked: true,
      };
      set({
        sessions: get().sessions.map((s) =>
          s.id === activeId ? { ...s, ...patch } : s
        ),
      });
      void (async () => {
        try {
          await persistSessionPatch(activeId, { agentSegments });
        } catch (error) {
          rollbackSessionPatch(activeId, { agentSegments }, active, set, get);
          handleSessionApiError(
            activeId,
            error,
            "Failed to save agent segment",
            set,
            get
          );
        }
      })();
      return;
    }

    const draftBody = draftFromRun(closed, now);
    if (!draftBody) return;

    const draft: Session = { ...draftBody, id: uid() };
    set({ sessions: [...get().sessions, draft] });

    void (async () => {
      try {
        const created = await serialWrite("sessions", () =>
          writeEntity<Session>(
            "sessions",
            "create",
            draft.id,
            draft as unknown as Record<string, unknown>
          )
        );
        if (created) {
          set({
            sessions: get().sessions.map((s) =>
              s.id === draft.id ? { ...draft, ...created } : s
            ),
          });
        }
      } catch (error) {
        // The hours already happened. Keep the local draft so they can still
        // be classified; dropping it made the agent time disappear.
        set({
          error:
            error instanceof Error
              ? error.message
              : "Failed to save agent draft",
        });
      }
    })();
  },

  pauseSessionForIdle: async (idleSeconds) => {
    const id = get().activeSessionId;
    if (!id) return;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return;
    const normalized = normalizeSession(session);
    if (normalized.state !== "running") return;
    if (normalized.pendingIdleRecovery?.status === "pending") return;

    const now = Date.now();
    const startedIdleAt = idleStartedAt(now, idleSeconds);
    const durationSeconds = durationAtIdleStart(normalized, now, idleSeconds);
    const recovery: IdleRecovery = {
      id: uid(),
      detectedAt: now,
      idleStartedAt: startedIdleAt,
      idleSeconds,
      status: "pending",
    };
    const patch: Partial<Session> = {
      paused: true,
      state: "paused",
      durationSeconds,
      frozenAt: startedIdleAt,
      pendingIdleRecovery: recovery,
      updatedAt: now,
      unacked: true,
    };

    const previousPending = get().pendingIdleRecoverySessionId;
    set({
      sessions: get().sessions.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      pendingIdleRecoverySessionId: id,
    });
    try {
      await persistSessionPatch(id, patch);
    } catch (error) {
      rollbackSessionPatch(id, patch, session, set, get);
      if (get().pendingIdleRecoverySessionId === id) {
        set({ pendingIdleRecoverySessionId: previousPending });
      }
      handleSessionApiError(id, error, "Failed to pause for idle", set, get);
    }
  },

  markIdleReturn: (awaySeconds) => {
    const id = get().pendingIdleRecoverySessionId ?? get().activeSessionId;
    if (!id) return;
    const session = get().sessions.find((s) => s.id === id);
    const recovery = session?.pendingIdleRecovery;
    if (!session || !isResolvable(recovery) || recovery.returnedAt) return;

    const now = Date.now();
    const byReading = recovery.idleStartedAt + Math.max(0, awaySeconds) * 1000;
    const returnedAt = Math.max(now, byReading);
    const pendingIdleRecovery = { ...recovery, returnedAt };
    const updatedAt = Date.now();
    const patch = { pendingIdleRecovery, updatedAt };

    set({
      sessions: get().sessions.map((s) =>
        s.id === id ? { ...s, ...patch, unacked: true } : s
      ),
      pendingIdleRecoverySessionId: id,
    });
    // Persist through the session lane so a timer whose create is still on the
    // wire writes `returnedAt` under the server id once that create lands.
    void persistSessionPatch(id, patch).catch((error) => {
      rollbackSessionPatch(id, patch, session, set, get);
      handleSessionApiError(id, error, "Failed to mark idle return", set, get);
    });
  },

  resolveIdleRecovery: async (action: IdleRecoveryAction) => {
    const id = get().pendingIdleRecoverySessionId;
    if (!id) return null;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) {
      set({ pendingIdleRecoverySessionId: null });
      return null;
    }
    const normalized = normalizeSession(session);
    const recovery = normalized.pendingIdleRecovery;
    if (!isResolvable(recovery)) {
      set({ pendingIdleRecoverySessionId: null });
      return null;
    }

    const now = Date.now();
    const resolution = resolveIdleRecoveryPatch(normalized, recovery, action, now);
    const patch = { ...resolution.patch, updatedAt: now, unacked: true as const };
    const clearActive = resolution.clearsActiveSession;
    const draft: Session | null = resolution.draft
      ? { ...resolution.draft, id: uid() }
      : null;

    set({
      sessions: [
        ...get().sessions.map((s) => {
          if (s.id !== id) return s;
          const next = { ...s, ...patch } as Session;
          if (patch.frozenAt == null) delete next.frozenAt;
          return next;
        }),
        ...(draft ? [draft] : []),
      ],
      pendingIdleRecoverySessionId: null,
      ...(clearActive ? { activeSessionId: null } : {}),
    });

    try {
      await persistSessionPatch(id, patch);
    } catch (error) {
      set({
        sessions: get()
          .sessions.filter((s) => !draft || s.id !== draft.id)
          .map((s) => (s.id === id ? session : s)),
        pendingIdleRecoverySessionId: id,
        ...(clearActive ? { activeSessionId: id } : {}),
      });
      handleSessionApiError(id, error, "Failed to resolve idle time", set, get);
      return null;
    }

    if (draft) {
      try {
        const created = await serialWrite("sessions", () =>
          writeEntity<Session>(
            "sessions",
            "create",
            draft.id,
            draft as unknown as Record<string, unknown>
          )
        );
        if (created) {
          set({
            sessions: get().sessions.map((s) => (s.id === draft.id ? { ...draft, ...created } : s)),
          });
        }
      } catch (error) {
        // Idle time is already resolved. Keep the split draft locally so those
        // hours are not thrown away with a refused create.
        set({
          error:
            error instanceof Error
              ? error.message
              : "Failed to save idle draft",
        });
      }
    }

    if (action === "finish_at_idle" && get().preferences?.gameModeEnabled) {
      const banked = get().sessions.find((s) => s.id === id);
      if (banked && normalizeSession(banked).state === "confirmed") {
        void get().awardSessionConfirmation(banked, false);
      }
    }

    return describeIdleResolution(resolution, normalized, recovery, now);
  },

  pauseSession: async () => {
    const id = get().activeSessionId;
    if (!id) return;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return;
    const normalized = normalizeSession(session);
    if (!normalized || normalized.state !== "running") return;

    const duration = elapsedFor(normalized);
    // Stamp when active work stopped so reports don't use a later confirm time as endedAt.
    const frozenAt = Date.now();
    const patch = { paused: true as const, state: "paused" as const, durationSeconds: duration, frozenAt };

    await applySessionPatch(id, patch, "Failed to pause session", set, get);
  },

  markCompletionAlarm: (sessionId, estimateMinutes) => {
    set({
      sessions: get().sessions.map((s) =>
        s.id === sessionId ? { ...s, completionAckMinutes: estimateMinutes } : s
      ),
      completionAlarmSessionId: sessionId,
    });
  },

  dismissCompletionAlarm: () => {
    if (get().completionAlarmSessionId) set({ completionAlarmSessionId: null });
  },

  extendSession: async (minutes) => {
    const id = get().activeSessionId;
    if (!id || !minutes || minutes <= 0) return;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return;
    const normalized = normalizeSession(session);
    if (normalized.state !== "running" && normalized.state !== "paused") return;

    const task = get().tasks.find((t) => t.id === normalized.taskId);
    const base =
      normalized.estimateMinutes ??
      task?.estimateMinutes ??
      Math.ceil(elapsedFor(normalized) / 60);

    // estimateMinutes stays local-only (matches startSession); the new target
    // exceeds completionAckMinutes, so the completion detector re-arms.
    set({
      sessions: get().sessions.map((s) =>
        s.id === id ? { ...s, estimateMinutes: base + minutes } : s
      ),
      completionAlarmSessionId: null,
    });

    if (normalized.state === "paused" && !idleBlocksTimer(normalized)) {
      await get().resumeSession();
    }
  },

  resumeSession: async () => {
    const id = get().activeSessionId;
    if (!id) return;
    
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return;
    const normalized = normalizeSession(session);
    if (normalized.state !== "paused") return;
    if (idleBlocksTimer(normalized)) return;
    // `startedAt` is the immutable first start (session-timeline.ts). The new
    // running stretch goes in `resumedAt`, or elapsed re-counts the pause.
    const patch = {
      paused: false as const,
      state: "running" as const,
      resumedAt: Date.now(),
      // JSON drops `undefined`, so the pause stamp has to be sent as null or
      // a later load puts the old freeze back on a running timer.
      frozenAt: null,
      // Review already clears the local end. The server row can still hold it,
      // and a later load would treat that row as finished.
      endedAt: null,
      // Saving a classified timer as a draft used to leave `isDraft` on the
      // server. Resume has to write the local flag back or a reload asks for
      // a new task name.
      isDraft: normalized.isDraft === true,
    };
    await applySessionPatch(id, patch, "Failed to resume session", set, get);
  },

  finishSession: async () => {
    const classifying = waitForDraftClassify();
    if (classifying) await classifying;
    const id = get().activeSessionId;
    if (!id) return;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return;
    const normalized = normalizeSession(session);
    if (normalized.state !== "running" && normalized.state !== "paused") return;
    if (idleBlocksTimer(normalized)) return;
    // Stay synchronous when there is no typed note, so a confirm that starts
    // in the same turn still sees the timer close.
    if (pendingSessionNote() && !(await savePendingSessionNote(get))) return;
    const currentId = get().activeSessionId;
    const saved = currentId ? get().sessions.find((s) => s.id === currentId) : undefined;
    if (!saved || (saved.id !== id && resolveSessionId(id) !== saved.id)) return;
    const current = normalizeSession(saved);
    // If already paused, keep the pause timestamp — don't stretch endedAt to "now".
    const durationSeconds =
      current.state === "paused" ? current.durationSeconds : elapsedFor(current);
    const frozenAt =
      current.state === "paused"
        ? (current.frozenAt ??
            Math.min(Date.now(), current.startedAt + durationSeconds * 1000))
        : Date.now();
    const patch: Partial<Session> = {
      state: "finishing",
      paused: true,
      frozenAt,
      durationSeconds,
      // Back from review used to live only in a page ref, so a reload resumed
      // a timer that had been paused before Finish.
      finishFromPaused: current.state === "paused",
    };

    await applySessionPatch(saved.id, patch, "Failed to finish session", set, get);
  },

  resumeFromFinishing: async () => {
    const id = get().activeSessionId;
    if (!id) return;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return;
    const normalized = normalizeSession(session);
    if (normalized.state !== "finishing") return;
    if (idleBlocksTimer(normalized)) return;
    const patch = {
      state: "running" as const,
      paused: false,
      resumedAt: Date.now(),
      frozenAt: null,
      endedAt: null,
      isDraft: normalized.isDraft === true,
      finishFromPaused: null,
    };

    await applySessionPatch(id, patch, "Failed to resume session", set, get);
  },

  confirmSession: async (adjustedSeconds, bounds) => {
    const classifying = waitForDraftClassify();
    if (classifying) await classifying;
    const id = get().activeSessionId;
    if (!id) return null;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return null;
    const normalized = normalizeSession(session);
    if (idleBlocksTimer(normalized)) return null;
    // A draft still waiting for a task is not hours yet. Confirming it here
    // used to bank the time after a classify write was refused.
    if (!isClassifiedSession(normalized) && (normalized.isDraft || normalized.state === "draft")) {
      return null;
    }
    if (pendingSessionNote() && !(await savePendingSessionNote(get))) return null;
    const currentId = get().activeSessionId;
    const saved = currentId ? get().sessions.find((s) => s.id === currentId) : undefined;
    if (!saved || (saved.id !== id && resolveSessionId(id) !== saved.id)) return null;
    beginSessionClose();
    try {
      return await confirmSessionNow(saved.id, saved, normalizeSession(saved), adjustedSeconds, bounds, set, get);
    } finally {
      endSessionClose();
    }
  },

  saveSessionAsDraft: async () => {
    const classifying = waitForDraftClassify();
    if (classifying) await classifying;
    const id = get().activeSessionId;
    if (!id) return false;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return false;
    const normalized = normalizeSession(session);
    if (idleBlocksTimer(normalized)) return false;
    if (pendingSessionNote() && !(await savePendingSessionNote(get))) return false;
    const currentId = get().activeSessionId ?? id;
    const patch: Partial<Session> = {
      state: "draft",
      // A timer that already has a task, or that stayed classified after the
      // task was deleted, is parked. It is not waiting for a new name.
      isDraft: !isClassifiedSession(normalized),
      paused: true,
      durationSeconds: elapsedFor(normalized),
      frozenAt: normalized.frozenAt ?? Date.now(),
      updatedAt: Date.now(),
    };
    beginSessionClose();
    try {
      return await applySessionPatch(currentId, patch, "Failed to save session as draft", set, get, {
        clearActive: true,
      });
    } finally {
      endSessionClose();
    }
  },

  reviewDraftSession: async (id) => {
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return false;
    if (normalizeSession(session).state !== "draft") return false;
    if (isExpiredDraft(session, Date.now())) {
      set({ error: "That draft has expired." });
      return false;
    }
    if (!(await adoptRemoteOpenTimers(get, set))) {
      set({ error: "Couldn't check for another open timer." });
      return false;
    }
    // Opening a draft while another timer is open used to leave that timer
    // running in the background, still counting, with no clock on screen.
    if (isClosingSession() || get().sessions.some((row) => row.id !== id && isOpenTimer(row))) {
      set({ error: "Finish or discard the open timer before reviewing a draft." });
      return false;
    }
    // A timer saved as a draft still has its task, or stayed classified after
    // that task was deleted. Asking for a new task name would log the hours
    // on a second task and leave the original one empty.
    const wasActive = get().activeSessionId;
    const patch = {
      state: "finishing" as const,
      paused: true,
      isDraft: !isClassifiedSession(session),
      frozenAt: session.frozenAt ?? Date.now(),
      endedAt: null,
    };
    set({ activeSessionId: id });
    const saved = await applySessionPatch(id, patch, "Failed to review draft", set, get);
    if (!saved && get().activeSessionId === id && wasActive !== id) {
      set({ activeSessionId: wasActive });
    }
    return saved;
  },

  discardSession: async () => {
    const classifying = waitForDraftClassify();
    if (classifying) await classifying;
    const id = get().activeSessionId;
    if (!id) return;
    await deleteSessionRecord(id, set, get, "Failed to discard session");
    if (!get().activeSessionId) clearSessionNoteDraft();
  },

  deleteDraftSession: async (id) => {
    const session = get().sessions.find((s) => s.id === id);
    if (!session || normalizeSession(session).state !== "draft") return;
    await deleteSessionRecord(id, set, get, "Failed to discard draft");
  },

  pruneExpiredDrafts: async () => {
    const now = Date.now();
    const expired = get().sessions.filter((session) => isExpiredDraft(session, now));
    for (const session of expired) {
      await get().deleteDraftSession(session.id);
    }
  },

  classifyDraftSession: async (taskId, projectId, billable) => {
    const run = (async () => {
      const id = get().activeSessionId;
      if (!id) return false;
      const session = get().sessions.find((s) => s.id === id);
      if (!session) return false;
      // A draft already on this project can still be named after the project is archived.
      if (projectId !== session.projectId && archivedProjectBlocksStart(projectId, get, set)) return false;
      const patch = { taskId, projectId, billable, isDraft: false, updatedAt: Date.now(), unacked: true as const };
      set({
        sessions: get().sessions.map((s) => (s.id === id ? { ...s, ...patch } : s)),
      });
      try {
        await persistSessionPatch(id, patch);
        await applyCompanionTags(taskId, session, get);
        return true;
      } catch (error) {
        rollbackSessionPatch(id, patch, session, set, get);
        handleSessionApiError(id, error, "Failed to classify draft", set, get);
        return false;
      }
    })();
    classifyDraftWrite = run;
    try {
      return await run;
    } finally {
      if (classifyDraftWrite === run) classifyDraftWrite = null;
    }
  },

  addSessionNote: async (text) => {
    const trimmed = text.trim();
    const id = get().activeSessionId;
    if (!id || !trimmed) return false;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return false;
    const note = { id: uid(), timestamp: elapsedFor(session), text: trimmed };
    const notes = [...(session.notes ?? []), note];
    const patch = { notes, updatedAt: Date.now(), unacked: true as const };
    set({ sessions: get().sessions.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
    try {
      await persistSessionPatch(id, patch);
      return true;
    } catch (error) {
      rollbackSessionPatch(id, patch, session, set, get);
      handleSessionApiError(id, error, "Failed to save note", set, get);
      return false;
    }
  },

  updateSessionNote: async (noteId, text) => {
    const trimmed = text.trim();
    const id = get().activeSessionId;
    if (!id || !trimmed) return false;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return false;
    const notes = (session.notes ?? []).map((note) => (note.id === noteId ? { ...note, text: trimmed } : note));
    const patch = { notes, updatedAt: Date.now(), unacked: true as const };
    set({ sessions: get().sessions.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
    try {
      await persistSessionPatch(id, patch);
      return true;
    } catch (error) {
      rollbackSessionPatch(id, patch, session, set, get);
      handleSessionApiError(id, error, "Failed to save note", set, get);
      return false;
    }
  },

  deleteSessionNote: async (noteId) => {
    const id = get().activeSessionId;
    if (!id) return false;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return false;
    const notes = (session.notes ?? []).filter((note) => note.id !== noteId);
    const deletedNoteIds = Array.from(new Set([...(session.deletedNoteIds ?? []), noteId]));
    const patch = { notes, deletedNoteIds, updatedAt: Date.now(), unacked: true as const };
    set({ sessions: get().sessions.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
    try {
      await persistSessionPatch(id, patch);
      return true;
    } catch (error) {
      rollbackSessionPatch(id, patch, session, set, get);
      handleSessionApiError(id, error, "Failed to delete note", set, get);
      return false;
    }
  },

  stopSession: async () => {
    const classifying = waitForDraftClassify();
    if (classifying) await classifying;
    const id = get().activeSessionId;
    if (!id) return null;
    const session = get().sessions.find((s) => s.id === id);
    if (!session) return null;

    const normalized = normalizeSession(session);
    if (idleBlocksTimer(normalized)) return null;
    // Same rule as confirm: unclassified hours are not banked yet.
    if (!isClassifiedSession(normalized) && (normalized.isDraft || normalized.state === "draft")) {
      return null;
    }
    if (pendingSessionNote() && !(await savePendingSessionNote(get))) return null;
    const currentId = get().activeSessionId;
    const saved = currentId ? get().sessions.find((s) => s.id === currentId) : undefined;
    if (!saved || (saved.id !== id && resolveSessionId(id) !== saved.id)) return null;
    beginSessionClose();
    try {
      return await stopSessionNow(saved.id, saved, normalizeSession(saved), set, get);
    } finally {
      endSessionClose();
    }
  },

  adjustSessionDuration: async (id, seconds) => {
    const previous = get().sessions.find((s) => s.id === id);
    const patch = { durationSeconds: seconds, updatedAt: Date.now(), unacked: true as const };
    set({
      error: null,
      sessions: get().sessions.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
    try {
      const updated = await serialWrite("sessions", () =>
        writeEntity<Session>("sessions", "update", resolveSessionId(id), patch)
      );
      if (updated) {
        const next = normalizeSession({ ...updated });
        delete next.unacked;
        set({ sessions: get().sessions.map((s) => (s.id === id ? next : s)) });
      }
    } catch (error) {
      if (previous) rollbackSessionPatch(id, patch, previous, set, get);
      set({ error: error instanceof Error ? error.message : 'Failed to adjust session' });
      throw error;
    }
  },

  addManualSession: async (input) => {
    const projectId = input.projectId?.trim() || "";
    const project = projectId ? get().projects.find((p) => p.id === projectId) : undefined;
    if (projectId && !project) {
      set({ error: "Project not found" });
      return null;
    }
    if (project && isProjectArchived(project)) {
      set({ error: "That project is archived." });
      return null;
    }
    if (!input.startedAt || !input.endedAt || input.endedAt <= input.startedAt) {
      set({ error: "End time must be after start time" });
      return null;
    }

    set({ isLoading: true, error: null });
    try {
      let taskId = input.taskId ?? "";
      const createdTitle = !taskId ? (input.taskTitle ?? "").trim() : "";
      if (!taskId) {
        if (!createdTitle) {
          set({ error: "Task is required" });
          return null;
        }
        taskId = await taskForManualLog(get, projectId, createdTitle);
      } else {
        const existing = get().tasks.find((t) => t.id === taskId);
        if (!existing) {
          set({ error: "Task not found" });
          return null;
        }
        const nextTitle = input.taskTitle?.trim();
        if (nextTitle && nextTitle !== existing.title) {
          await get().updateTask(taskId, { title: nextTitle });
        }
      }

      const durationSeconds = Math.max(1, Math.round((input.endedAt - input.startedAt) / 1000));
      const notes =
        input.description?.trim()
          ? [{ id: uid(), timestamp: 0, text: input.description.trim() }]
          : [];
      const payload = {
        taskId,
        projectId,
        billable: input.billable ?? project?.billable ?? false,
        startedAt: input.startedAt,
        endedAt: input.endedAt,
        durationSeconds,
        paused: true,
        state: "confirmed" as const,
        isDraft: false,
        notes,
        source: "manual" as const,
        updatedAt: Date.now(),
      };

      const local = normalizeSession({ ...payload, id: uid() });
      const created = await serialWrite("sessions", () =>
        writeEntity<Session>("sessions", "create", local.id, { ...payload })
      );
      if (!created) {
        set({ sessions: [...get().sessions, local] });
        if (createdTitle) forgetManualTask(projectId, createdTitle);
        if (get().preferences?.gameModeEnabled) {
          void get().awardSessionConfirmation(local, true);
        }
        return local;
      }

      const session = normalizeSession({
        ...created,
        state: "confirmed",
        paused: true,
        isDraft: false,
        notes: created.notes?.length ? created.notes : notes,
        endedAt: created.endedAt ?? input.endedAt,
        durationSeconds: created.durationSeconds || durationSeconds,
      });
      set({ sessions: [...get().sessions, session] });
      if (createdTitle) forgetManualTask(projectId, createdTitle);
      if (get().preferences?.gameModeEnabled) {
        void get().awardSessionConfirmation(session, true);
      }
      return session;
    } catch (error) {
      set({ error: error instanceof Error ? error.message : "Failed to add time entry" });
      return null;
    } finally {
      set({ isLoading: false });
    }
  },

  updateManualSession: async (id, input) => {
    const existing = get().sessions.find((s) => s.id === id);
    if (!existing) {
      set({ error: "Session not found" });
      return null;
    }
    const projectId = input.projectId?.trim() || "";
    if (projectId && !get().projects.some((p) => p.id === projectId)) {
      set({ error: "Project not found" });
      return null;
    }
    if (!input.startedAt || !input.endedAt || input.endedAt <= input.startedAt) {
      set({ error: "End time must be after start time" });
      return null;
    }

    set({ isLoading: true, error: null });
    // A refused hours write used to leave a rename or project move on the task.
    let undoTask: { id: string; title: string; projectId: string | null } | null = null;
    const restoreTaskEdit = async () => {
      if (!undoTask) return;
      const previous = undoTask;
      undoTask = null;
      try {
        await get().updateTask(previous.id, { title: previous.title, projectId: previous.projectId });
      } catch {
        // The hours error is the one the dialog shows. A failed undo stays on
        // the task until the next successful edit.
      }
    };
    try {
      let taskId = input.taskId ?? existing.taskId ?? "";
      const createdTitle = input.taskTitle?.trim() && !input.taskId ? input.taskTitle.trim() : "";
      if (createdTitle) {
        taskId = await taskForManualLog(get, projectId, createdTitle);
      } else if (taskId) {
        const t = get().tasks.find((x) => x.id === taskId);
        if (!t) {
          set({ error: "Task not found" });
          return null;
        }
        const nextTitle = input.taskTitle?.trim();
        const taskPatch: { title?: string; projectId?: string | null } = {};
        if (nextTitle && nextTitle !== t.title) taskPatch.title = nextTitle;
        // Keep task ↔ project consistent when this is the task's only log.
        // Moving the task while other hours stay on the old project splits the work.
        const taskHasOtherHours = get().sessions.some(
          (session) => session.id !== id && session.taskId === taskId
        );
        if (!taskHasOtherHours && (t.projectId || "") !== projectId) {
          taskPatch.projectId = projectId || null;
        }
        if (Object.keys(taskPatch).length > 0) {
          undoTask = { id: taskId, title: t.title, projectId: t.projectId ?? null };
          await get().updateTask(taskId, taskPatch);
        }
      } else {
        set({ error: "Task is required" });
        return null;
      }

      // The edit dialog only has minute clocks. A paused timer can have a
      // shorter worked duration than that wall span, and the original stamps
      // can include seconds. Saving the same clocks must keep both.
      const sameMinute = (left: number, right: number) => Math.floor(left / 60_000) === Math.floor(right / 60_000);
      const clocksUnchanged =
        typeof existing.endedAt === "number" &&
        sameMinute(input.startedAt, existing.startedAt) &&
        sameMinute(input.endedAt, existing.endedAt);
      const startedAt = clocksUnchanged ? existing.startedAt : input.startedAt;
      const endedAt = clocksUnchanged ? existing.endedAt! : input.endedAt;
      const durationSeconds = clocksUnchanged
        ? existing.durationSeconds
        : Math.max(1, Math.round((endedAt - startedAt) / 1000));
      // The report joins every note into one description. Saving that same
      // text must keep the original notes, including their timestamps.
      const joinedNotes = (existing.notes ?? [])
        .map((note) => note.text?.trim())
        .filter(Boolean)
        .join("; ");
      const notes =
        input.description === undefined || input.description.trim() === joinedNotes
          ? existing.notes ?? []
          : input.description.trim()
            ? [{ id: uid(), timestamp: 0, text: input.description.trim() }]
            : [];

      const patch = {
        taskId,
        projectId,
        billable: input.billable ?? existing.billable,
        startedAt,
        endedAt,
        durationSeconds,
        paused: true,
        state: "confirmed" as const,
        isDraft: false,
        notes,
        updatedAt: Date.now(),
        unacked: true as const,
      };

      // Local-only ids must be created on the server (same as confirmSession),
      // otherwise edits only live in memory and vanish after restart.
      if (!isRemoteId(id)) {
        // With a create already queued, writeEntity replaces it rather than
        // creating the row a second time.
        const created = await serialWrite("sessions", () =>
          writeEntity<Session>("sessions", "create", id, { ...patch })
        );
        if (created) {
          const session = normalizeSession({
            ...created,
            ...patch,
            notes: created.notes?.length ? created.notes : notes,
          });
          set({ sessions: get().sessions.map((s) => (s.id === id ? session : s)) });
          if (createdTitle) forgetManualTask(projectId, createdTitle);
          return session;
        }
        const updated = normalizeSession({ ...existing, ...patch, id, unacked: true });
        set({ sessions: get().sessions.map((s) => (s.id === id ? updated : s)) });
        if (createdTitle) forgetManualTask(projectId, createdTitle);
        return updated;
      }

      const remote = await serialWrite("sessions", () =>
        writeEntity<Session>("sessions", "update", id, { ...patch })
      );
      if (!remote) {
        const updated = normalizeSession({ ...existing, ...patch, id, unacked: true });
        set({ sessions: get().sessions.map((s) => (s.id === id ? updated : s)) });
        if (createdTitle) forgetManualTask(projectId, createdTitle);
        return updated;
      }
      // Trust what the server actually stored — overlaying `patch` last hid
      // partial writes (e.g. startedAt only in JSONB) until the next reload.
      const session = normalizeSession({
        ...existing,
        ...remote,
        // Keep client-only latches the API does not round-trip.
        estimateMinutes: existing.estimateMinutes,
        completionAckMinutes: existing.completionAckMinutes,
        notes: Array.isArray(remote.notes) && remote.notes.length ? remote.notes : notes,
        state: "confirmed",
        paused: true,
        isDraft: false,
      });
      delete session.unacked;

      const startedDrift =
        typeof session.startedAt === "number" &&
        Math.abs(session.startedAt - patch.startedAt) > 60_000;
      const endedDrift =
        typeof session.endedAt === "number" &&
        Math.abs((session.endedAt ?? 0) - patch.endedAt) > 60_000;
      if (startedDrift || endedDrift) {
        await restoreTaskEdit();
        set({
          error:
            "Server did not persist the new time range. Redeploy the sessions edge function, then try again.",
        });
        return null;
      }

      set({ sessions: get().sessions.map((s) => (s.id === id ? session : s)) });
      if (createdTitle) forgetManualTask(projectId, createdTitle);
      return session;
    } catch (error) {
      await restoreTaskEdit();
      set({ error: error instanceof Error ? error.message : "Failed to update time entry" });
      return null;
    } finally {
      set({ isLoading: false });
    }
  },

  markSessionsBilledThrough: async (sessionIds, billedThrough) => {
    const cutoff = parseBilledThrough(billedThrough);
    if (!cutoff || sessionIds.length === 0) return;
    let failed = false;
    for (const id of sessionIds) {
      const session = get().sessions.find((row) => row.id === id);
      if (!session) continue;
      if (!shouldAdvanceBilledThrough(session.billedThrough, cutoff) && parseBilledThrough(session.billedThrough)) {
        continue;
      }
      const saved = await applySessionPatch(
        id,
        { billedThrough: cutoff },
        "Failed to mark time billed",
        set,
        get
      );
      if (!saved) failed = true;
    }
    if (failed) throw new Error("Failed to mark time billed");
  },
});
