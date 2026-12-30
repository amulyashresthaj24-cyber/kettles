/**
 * Pure helpers over store rows: session normalisation and repair, display
 * fallbacks, project patch rules, id remaps. No network, no store access.
 */

import { parseBilledThrough, toLocalDateString } from "../billed";
import { normalizeDueDay } from "../task-dates";
import { applyProjectClientPatch } from "../clients";
import { activeSince, elapsedSecondsFor } from "../session-timeline";
import type { IdRemap } from "../sync-engine";
import type { Project, Session, Task, TaskStatus, Urgency } from "../types";
import type { RemapSlice, TaskPatch } from "./types";

export function normalizeSession(session: Session): Session {
  // A finished draft can still carry `isDraft` and an end time with no state.
  // Treating that end time as confirmed would bill unclassified hours.
  const state =
    session.state ??
    (session.endedAt && session.isDraft === true
      ? "draft"
      : session.endedAt
        ? "confirmed"
        : session.paused
          ? "paused"
          : "running");
  return {
    ...session,
    taskId: session.taskId ?? "",
    projectId: session.projectId ?? "",
    paused: state === "paused" || state === "finishing" || session.paused === true,
    state,
    notes: session.notes ?? [],
    // A missing task used to mean "draft". After the task is deleted the hours
    // stay classified, including older rows that never stored `isDraft`.
    isDraft:
      session.isDraft ??
      (state === "draft" || (!session.taskId && state !== "confirmed" && !session.endedAt)),
    estimateMinutes: session.estimateMinutes,
  };
}

/**
 * True when the server minted this id. Local rows come from `uid()` (16 chars);
 * Postgres mints 36-char uuids. The threshold is asserted by a test in
 * store-sessions.test.ts so a change to `uid()` can't silently reroute writes.
 */
export function isRemoteId(id: string): boolean {
  return id.length >= 20;
}

export function elapsedFor(session: Session) {
  return elapsedSecondsFor(normalizeSession(session));
}

// If a "running" session's startedAt is older than this, treat it as stale
// (app was killed / machine slept) and freeze it instead of letting elapsed
// balloon into hours or days on the next open.
export const STALE_RUNNING_THRESHOLD_MS = 4 * 60 * 60 * 1000; // 4 hours

/**
 * A live timer cannot also be ended. Reopening a banked draft used to leave
 * `endedAt` in place, so the next load treated the row as finished and the
 * hours disappeared from both the timer and the drafts list.
 */
export function reopenEndedTimers(sessions: Session[]): Session[] {
  return sessions.map((session) => {
    if (!session.endedAt) return session;
    const state = normalizeSession(session).state;
    if (state !== "running" && state !== "paused" && state !== "finishing") return session;
    const next = { ...session };
    delete next.endedAt;
    return next;
  });
}

/**
 * A running timer cannot still be frozen at the last pause. Resume used to
 * drop `frozenAt` only on this device, so a later load put the pause stamp
 * back and Adjust treated that old pause as the end of the live stretch.
 */
export function clearRunningFrozenAt(sessions: Session[]): Session[] {
  return sessions.map((session) => {
    if (session.frozenAt == null) return session;
    if (normalizeSession(session).state !== "running") return session;
    const next = { ...session };
    delete next.frozenAt;
    return next;
  });
}

/**
 * A timer that already has a task, or that stayed classified after the task
 * was deleted, is not waiting for a name. Saving it as a draft used to stamp
 * `isDraft`, and a later reload treated the running timer as unclassified.
 */
export function isClassifiedSession(session: Pick<Session, "taskId" | "isDraft">): boolean {
  return !!session.taskId || session.isDraft === false;
}

/** A finishing timer that still needs a task before the hours can be banked. */
export function needsDraftClassify(
  session: Pick<Session, "taskId" | "isDraft" | "state" | "endedAt" | "paused">
): boolean {
  const normalized = normalizeSession(session as Session);
  return (
    normalized.state === "finishing" &&
    !isClassifiedSession(normalized) &&
    (normalized.isDraft === true || session.state === "draft")
  );
}

/** Clear a stale draft flag on a live timer that is already classified. */
export function repairClassifiedTimers(sessions: Session[]): Session[] {
  return sessions.map((session) => {
    const state = normalizeSession(session).state;
    if (state !== "running" && state !== "paused" && state !== "finishing") return session;
    if (!session.taskId || session.isDraft !== true) return session;
    return { ...session, isDraft: false };
  });
}

/** A timer that is still on the clock: running, paused, or waiting for review. */
export function isOpenTimer(session: Session): boolean {
  // A leftover end stamp does not close a timer whose state is still live.
  // Load clears that stamp; until then the clock is still open.
  const state = normalizeSession(session).state;
  return state === "running" || state === "paused" || state === "finishing";
}

/**
 * Keep one open timer. A second device, or a start that raced the first load,
 * used to leave another running row with no `endedAt`. Prefer the timer this
 * device already had open; otherwise keep the newest start. Extra running
 * timers are paused so they stop accruing.
 */
export function reconcileOpenTimers(
  sessions: Session[],
  preferredId?: string | null,
  now = Date.now()
): { sessions: Session[]; activeSessionId: string | null } {
  const open = sessions.filter(isOpenTimer);
  if (open.length === 0) return { sessions, activeSessionId: null };

  const preferred = preferredId ? open.find((session) => session.id === preferredId) : undefined;
  const keep =
    preferred ??
    open.slice().sort((a, b) => b.startedAt - a.startedAt || b.id.localeCompare(a.id))[0];

  if (open.length === 1) return { sessions, activeSessionId: keep.id };

  return {
    activeSessionId: keep.id,
    sessions: sessions.map((session) => {
      if (session.id === keep.id || !isOpenTimer(session)) return session;
      const normalized = normalizeSession(session);
      if (normalized.state !== "running") {
        return { ...session, paused: true, state: normalized.state === "finishing" ? "finishing" : "paused" };
      }
      return {
        ...session,
        state: "paused" as const,
        paused: true,
        durationSeconds: elapsedFor(normalized),
        frozenAt: now,
      };
    }),
  };
}

export function freezeStaleRunning(sessions: Session[]): Session[] {
  const now = Date.now();
  return sessions.map((s) => {
    if (s.state !== "running" || s.endedAt) return s;
    // Measure the *current running stretch*, not the original start — a session
    // started this morning and resumed a minute ago is not stale.
    if (now - activeSince(s) <= STALE_RUNNING_THRESHOLD_MS) return s;
    // Cap only the untrusted stretch. Time banked by earlier stretches is real
    // work and must survive the freeze.
    const banked = s.durationSeconds ?? 0;
    const capped = banked + Math.min(
      Math.max(0, Math.floor((now - activeSince(s)) / 1000)),
      Math.floor(STALE_RUNNING_THRESHOLD_MS / 1000)
    );
    return {
      ...s,
      state: "paused" as const,
      paused: true,
      durationSeconds: capped,
      frozenAt: s.frozenAt ?? activeSince(s) + (capped - banked) * 1000,
    };
  });
}

/**
 * One-off repair for rows written by the old resume path.
 *
 * That path stamped `startedAt` with the resume moment and left an older
 * `resumedAt` from idle recovery in place. `activeSince` prefers `resumedAt`,
 * so those rows measure elapsed from a stamp that predates their own start and
 * bill the gap between the two. Under the old semantics `startedAt` *was* the
 * last resume, so it is the trustworthy value — drop the stale stamp.
 *
 * Correct rows have `resumedAt >= startedAt` and are left untouched.
 */
export function repairStaleResumedAt(sessions: Session[]): Session[] {
  return sessions.map((s) => {
    if (s.resumedAt == null || s.resumedAt >= s.startedAt) return s;
    const { resumedAt: _stale, ...rest } = s;
    return rest as Session;
  });
}

/**
 * Repairs that have to run on a cached timer list before it is shown.
 * Load and rehydrate used to drift: a running row could keep an old pause
 * stamp after a reload, and Stop then logged that pause as the end time.
 */
export function repairCachedSessions(sessions: Session[]): Session[] {
  return repairClassifiedTimers(
    clearRunningFrozenAt(reopenEndedTimers(repairStaleResumedAt(sessions.map(normalizeSession))))
  );
}

/**
 * The alarm id used to live only in memory. After a reload the timer stayed
 * paused at its estimate, and Resume skipped the prompt because the latch
 * on the session was still set.
 */
export function restoreCompletionAlarm(
  sessions: Session[],
  activeSessionId: string | null
): string | null {
  if (!activeSessionId) return null;
  const active = sessions.find((session) => session.id === activeSessionId);
  if (!active || normalizeSession(active).state !== "paused") return null;
  // Keep going resumes the timer, so a paused row that already acknowledged
  // its estimate is still waiting on the extend/finish prompt.
  const acknowledged = active.completionAckMinutes ?? 0;
  if (acknowledged <= 0) return null;
  if (active.estimateMinutes != null && acknowledged < active.estimateMinutes) return null;
  return active.id;
}

function sessionRepairChanged(prior: Session, session: Session): boolean {
  // Filling in a missing state is not a repair the server has to store.
  // Comparing the raw row would mark every legacy timer unacked on reload.
  const before = normalizeSession(prior);
  return (
    (before.state ?? "") !== (session.state ?? "") ||
    !!before.paused !== !!session.paused ||
    (prior.frozenAt ?? null) !== (session.frozenAt ?? null) ||
    (prior.endedAt ?? null) !== (session.endedAt ?? null) ||
    !!before.isDraft !== !!session.isDraft ||
    (prior.durationSeconds ?? 0) !== (session.durationSeconds ?? 0) ||
    (prior.resumedAt ?? null) !== (session.resumedAt ?? null)
  );
}

/**
 * A cache repair is a local edit the server has not stored. Without the
 * unacked stamp, a later merge can keep the repaired row (newer local clock)
 * and skip the persist that compares running → paused, leaving the server
 * timer running.
 */
export function ackLocalSessionRepairs(
  before: Session[],
  after: Session[],
  now = Date.now()
): Session[] {
  const previous = new Map(before.map((session) => [session.id, session]));
  return after.map((session) => {
    const prior = previous.get(session.id);
    if (!prior || !sessionRepairChanged(prior, session)) return session;
    return { ...session, updatedAt: now, unacked: true };
  });
}

export function withTaskDisplayFallbacks(tasks: Task[]) {
  return tasks.map((task) => ({
    ...task,
    title: task.title?.trim() || "Untitled task",
    projectId: task.projectId || null,
    urgency: task.urgency || "normal",
    status: task.status || "todo",
    dateRange: normalizeDueDay(task.dateRange) ?? task.dateRange,
  }));
}

export function withProjectDisplayFallbacks(projects: Project[]) {
  return projects.map((project) => ({
    ...project,
    name: project.name?.trim() || "Untitled project",
    color: project.color || "indigo",
    billable: project.billable ?? false,
    status: project.status || "active",
  }));
}

/**
 * Stand-in tasks for sessions whose task is not in the loaded list yet.
 *
 * Only for a task that will still exist: one created offline whose create has
 * not synced (`mayStillExist`). A task the server no longer has was deleted;
 * inventing a stand-in for it put an undeletable "Untitled task" in every task
 * list. Its sessions keep their time and show as "Unknown task" in reports.
 * One stand-in per task id, however many sessions point at it.
 */
export function reconcileSessionTasks(
  tasks: Task[],
  sessions: Session[],
  mayStillExist: (taskId: string) => boolean = (taskId) => !isRemoteId(taskId)
) {
  const taskIds = new Set(tasks.map((task) => task.id));
  const seen = new Set<string>();
  const missingTasks = sessions
    .filter((session) => {
      const id = session.taskId;
      if (!id || taskIds.has(id) || seen.has(id) || !mayStillExist(id)) return false;
      seen.add(id);
      return true;
    })
    .map((session) => {
      const sessionData = session as Session & { taskTitle?: string; title?: string };
      return {
        id: session.taskId,
        title: sessionData.taskTitle?.trim() || sessionData.title?.trim() || "Untitled task",
        projectId: session.projectId,
        urgency: "normal" as Urgency,
        status: "todo" as TaskStatus,
        dateRange: toLocalDateString(new Date(session.startedAt)),
        createdAt: session.startedAt,
        updatedAt: session.endedAt ?? session.startedAt,
      };
    });

  return missingTasks.length > 0 ? [...tasks, ...missingTasks] : tasks;
}

/**
 * Re-apply the fields of a project patch whose empty value means "clear":
 * client, billed-through date, logo and description. Run after anything else
 * is merged in, so a response that omits a cleared field cannot bring it back.
 */
export function applyProjectPatchFields(project: Project, patch: Partial<Omit<Project, "id">>): Project {
  let next = project;
  if (patch.clientId === null || patch.clientId === "") {
    next = applyProjectClientPatch(next, { clientId: null });
  } else if (patch.clientId) {
    next = { ...next, clientId: patch.clientId };
  }
  if (patch.billedThrough === null || patch.billedThrough === "") {
    const cleared = { ...next };
    delete cleared.billedThrough;
    next = cleared;
  } else if (patch.billedThrough) {
    const parsed = parseBilledThrough(patch.billedThrough);
    if (parsed) {
      next = { ...next, billedThrough: parsed };
    } else {
      const cleared = { ...next };
      delete cleared.billedThrough;
      next = cleared;
    }
  }
  if (patch.logoPath === null || patch.logoPath === "") {
    const cleared = { ...next };
    delete cleared.logoPath;
    next = cleared;
  } else if (typeof patch.logoPath === "string") {
    next = { ...next, logoPath: patch.logoPath };
  }
  if (patch.completedAt === null) {
    const cleared = { ...next };
    delete cleared.completedAt;
    next = cleared;
  }
  if (patch.description === null || patch.description === "") {
    const cleared = { ...next };
    delete cleared.description;
    next = cleared;
  }
  return next;
}

/** A project as it looks once an edit is applied, before the server answers. */
export function projectWithPatch(project: Project, patch: Partial<Omit<Project, "id">>): Project {
  return applyProjectPatchFields(applyProjectClientPatch(project, patch), patch);
}

export function taskUpdatePayload(current: Task | undefined, patch: TaskPatch) {
  return current ? { ...current, ...patch } : patch;
}

/**
 * Rewrite every reference to a local id the server replaced on create.
 *
 * Unhandled, the local row survived beside the server row: offline time was
 * billed twice, and an offline task could not be edited (updates went out with
 * an id the server rejects) while its sessions showed a placeholder task.
 * If the server copy was already loaded under the remote id, it is dropped in
 * favour of the local row, which carries any edits made since the create.
 */
function remapLedgerKeys(
  ledger: RemapSlice["characterLedger"] | undefined,
  localKey: string,
  remoteKey: string,
  remoteId: string
) {
  if (!ledger?.some((entry) => entry.idempotencyKey === localKey)) return ledger ?? [];
  return ledger.map((entry) =>
    entry.idempotencyKey === localKey
      ? { ...entry, idempotencyKey: remoteKey, sourceId: remoteId }
      : entry
  );
}

export function remapStoreIds(state: RemapSlice, remap: IdRemap): Partial<RemapSlice> {
  const { entity, localId, remoteId } = remap;
  const swap = <T extends string | null | undefined>(value: T): T =>
    (value === localId ? remoteId : value) as T;
  const rename = <T extends { id: string }>(rows: T[]): T[] =>
    rows.some((row) => row.id === localId)
      ? rows
          .filter((row) => row.id !== remoteId)
          .map((row) => (row.id === localId ? { ...row, id: remoteId } : row))
      : rows;

  switch (entity) {
    case "sessions":
      return {
        sessions: rename(state.sessions),
        activeSessionId: swap(state.activeSessionId),
        pendingIdleRecoverySessionId: swap(state.pendingIdleRecoverySessionId),
        completionAlarmSessionId: swap(state.completionAlarmSessionId),
        characterAwardedKeys: (state.characterAwardedKeys ?? []).map((key) =>
          key === `session:${localId}` ? `session:${remoteId}` : key
        ),
        characterLedger: remapLedgerKeys(state.characterLedger, `session:${localId}`, `session:${remoteId}`, remoteId),
      };
    case "tasks":
      return {
        tasks: rename(state.tasks),
        sessions: state.sessions.map((s) => (s.taskId === localId ? { ...s, taskId: remoteId } : s)),
        selectedTaskId: swap(state.selectedTaskId),
        characterAwardedKeys: (state.characterAwardedKeys ?? []).map((key) =>
          key === `task:${localId}` ? `task:${remoteId}` : key
        ),
        characterLedger: remapLedgerKeys(state.characterLedger, `task:${localId}`, `task:${remoteId}`, remoteId),
      };
    case "projects":
      return {
        projects: rename(state.projects),
        tasks: state.tasks.map((t) => (t.projectId === localId ? { ...t, projectId: remoteId } : t)),
        sessions: state.sessions.map((s) =>
          s.projectId === localId ? { ...s, projectId: remoteId } : s
        ),
        selectedProjectId: swap(state.selectedProjectId),
      };
    case "clients":
      return {
        clients: rename(state.clients),
        projects: state.projects.map((p) => (p.clientId === localId ? { ...p, clientId: remoteId } : p)),
      };
    default:
      return {};
  }
}
