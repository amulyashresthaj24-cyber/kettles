/** Matches TIMELINE_VERSION in src/lib/session-timeline.ts. */
export const COMPANION_TIMELINE_VERSION = 2;

function millis(value) {
  if (value == null || value === "") return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const text = String(value).trim();
  if (/^\d+$/.test(text)) {
    const asNumber = Number(text);
    return Number.isFinite(asNumber) ? asNumber : null;
  }
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : null;
}

export function companionSessionState(session) {
  if (!session) return "idle";
  return session.state || (session.endedAt ? "confirmed" : session.paused ? "paused" : "running");
}

/**
 * A live timer can still carry a leftover end time. The app clears that on
 * load; the companion has to treat the live state as open or it hides the clock
 * and can start a second one.
 */
export function companionIsActiveSession(session) {
  const state = companionSessionState(session);
  return state === "running" || state === "paused" || state === "finishing";
}

export function companionIdlePending(session) {
  return session?.pendingIdleRecovery?.status === "pending";
}

export function companionIsClassified(session) {
  return !!session?.taskId || session?.isDraft === false;
}

/**
 * Accumulated duration plus the current stretch when running.
 * Version 2 timers keep `startedAt` as the first start and put the resume
 * moment in `resumedAt`. Counting from `startedAt` after a pause bills the break.
 */
export function companionElapsedSeconds(session, now = Date.now()) {
  if (!session) return 0;
  const banked = Number(session.durationSeconds || 0);
  if (companionSessionState(session) !== "running") return banked;
  const since = millis(session.resumedAt) ?? millis(session.startedAt) ?? now;
  return banked + Math.max(0, Math.floor((now - since) / 1000));
}

export function companionCanStart(projectId) {
  return Boolean(projectId);
}

/** A timer started from the companion must land on a project that is still live. */
export function companionProjectBlocksStart(project) {
  if (!project) return true;
  return project.archived === true || project.status === "archived";
}

export function companionCanResume(session) {
  return companionSessionState(session) === "paused" && !companionIdlePending(session);
}

export function companionCanEnd(session) {
  const state = companionSessionState(session);
  if (state !== "running" && state !== "paused") return false;
  if (companionIdlePending(session)) return false;
  return companionIsClassified(session);
}

export function companionPausePatch(session, now = Date.now()) {
  return {
    paused: true,
    state: "paused",
    durationSeconds: companionElapsedSeconds(session, now),
    frozenAt: now
  };
}

export function companionResumePatch(session, now = Date.now()) {
  return {
    paused: false,
    state: "running",
    resumedAt: now,
    // JSON drops undefined, so the pause stamp has to be sent as null.
    frozenAt: null,
    endedAt: null,
    isDraft: session?.isDraft === true
  };
}

export function companionEndPatch(session, now = Date.now()) {
  const state = companionSessionState(session);
  const durationSeconds = companionElapsedSeconds(session, now);
  const frozenAt = millis(session?.frozenAt);
  const endedAt = state === "paused" ? (frozenAt ?? now) : now;
  return {
    paused: true,
    state: "confirmed",
    endedAt,
    isDraft: false,
    durationSeconds,
    frozenAt: null
  };
}

export function companionStartPayload({ projectId, billable, selectedTags, now = Date.now() }) {
  return {
    projectId,
    billable: Boolean(billable),
    startedAt: now,
    durationSeconds: 0,
    paused: false,
    state: "running",
    isDraft: true,
    selectedTags: selectedTags || [],
    notes: [],
    timelineVersion: COMPANION_TIMELINE_VERSION
  };
}
