/**
 * Reading sessions from the server and merging them with the local cache:
 * incremental reads, pending-write overlays, and deletes made elsewhere.
 */

import { api } from "../supabase";
import { getSyncEngine } from "../sync-engine";
import type { Session } from "../types";
import { isRemoteId, normalizeSession } from "./model";

function isLiveTimerState(session: Session): boolean {
  const state = normalizeSession(session).state;
  return state === "running" || state === "paused" || state === "finishing";
}
import type { State } from "./types";

function applyPendingParentDeletes(session: Session, local?: Session): Session {
  const engine = getSyncEngine();
  const pendingProjects = engine.getPendingDeletes("projects");
  const pendingTasks = engine.getPendingDeletes("tasks");
  const projectGone = !!session.projectId && pendingProjects.has(session.projectId);
  const taskGone = !!session.taskId && pendingTasks.has(session.taskId);
  if (!projectGone && !taskGone && !(local?.billedThrough && !session.billedThrough)) {
    return session;
  }

  const next = { ...session };
  if (projectGone) {
    next.projectId = "";
    next.taskId = "";
  } else if (taskGone) {
    next.taskId = "";
  }
  if ((projectGone || taskGone) && normalizeSession(next).state !== "draft") {
    next.isDraft = false;
  }
  // The billed-through stamp is copied onto the session when its project is
  // deleted. Keep that local cutoff if the server row has not stored it yet.
  if (local?.billedThrough && !next.billedThrough) {
    next.billedThrough = local.billedThrough;
  }
  return next;
}

export function mergeSessionLists(remoteSessions: Session[], localSessions: Session[]) {
  const localSessionsMap = new Map(localSessions.map((s) => [s.id, s]));
  const remoteIds = new Set(remoteSessions.map((session) => session.id));
  const pendingUpdates = getSyncEngine().getPendingUpdates("sessions");

  const mergedRemote = remoteSessions.map((remote) => {
    const local = localSessionsMap.get(remote.id);
    const pending = pendingUpdates.get(remote.id);
    if (pending) {
      const pendingIdle =
        (pending as Partial<Session>).pendingIdleRecovery ?? local?.pendingIdleRecovery;
      // A queued idle pause can still be waiting when another device has
      // already resolved that same gap. Overlaying the queued pending row
      // would reopen a prompt the user already answered.
      const remoteIdleResolved =
        pendingIdle?.status === "pending" &&
        !!remote.pendingIdleRecovery &&
        remote.pendingIdleRecovery.status !== "pending" &&
        remote.pendingIdleRecovery.id === pendingIdle.id;
      if (remoteIdleResolved) {
        return applyPendingParentDeletes(remote, local);
      }
      const overlaid = normalizeSession({ ...remote, ...(pending as Partial<Session>) });
      // A queued resume can still be waiting after another device confirmed
      // the hours. Overlaying it would reopen the timer on the next load.
      if (
        normalizeSession(remote).state === "confirmed" &&
        isLiveTimerState(overlaid)
      ) {
        return applyPendingParentDeletes(remote, local);
      }
      return applyPendingParentDeletes(overlaid, local);
    }

    if (!local) return applyPendingParentDeletes(remote);

    // Another device, or the companion extension, can confirm or draft a timer
    // while this device still has an unacked open copy. Keeping that copy
    // would reopen the hours, and a later load would clear `endedAt` on the
    // server. A leftover `endedAt` on a still-live server row is different:
    // that drift is repaired after the merge.
    if (isLiveTimerState(local) && !isLiveTimerState(remote)) {
      const closed = applyPendingParentDeletes(remote, local);
      // The companion close wins the clock, but a note saved here may not
      // have reached the server yet. Dropping it would lose text the user
      // already saved. Keep those notes, and any note only the server has.
      if (!local.unacked) return closed;
      const localNotes = local.notes ?? [];
      const localIds = new Set(localNotes.map((note) => note.id));
      const deletedIds = new Set(local.deletedNoteIds ?? []);
      // A note missing locally is either deleted here or added on the server.
      // Only the tombstone tells those apart, so a deleted note stays gone.
      const remoteOnly = (closed.notes ?? []).filter(
        (note) => !localIds.has(note.id) && !deletedIds.has(note.id)
      );
      return normalizeSession({
        ...closed,
        notes: [...localNotes, ...remoteOnly],
        unacked: true,
        updatedAt: local.updatedAt ?? closed.updatedAt,
        deletedNoteIds: local.deletedNoteIds,
      });
    }

    // A queued idle pause can land, then another device can resolve the gap
    // before this device clears `unacked`. Keeping the local pending row would
    // reopen a prompt the user already answered.
    const remoteIdleResolved =
      local.pendingIdleRecovery?.status === "pending" &&
      !!remote.pendingIdleRecovery &&
      remote.pendingIdleRecovery.status !== "pending" &&
      remote.pendingIdleRecovery.id === local.pendingIdleRecovery.id;

    // Prefer a local edit the server has not acknowledged, or one whose local
    // stamp is newer. Clock comparison alone loses the edit when this device
    // is behind the server.
    const localUpdated = local.updatedAt ?? 0;
    const remoteUpdated = remote.updatedAt ?? 0;
    if (!remoteIdleResolved && (local.unacked || localUpdated > remoteUpdated)) {
      return applyPendingParentDeletes(
        normalizeSession({
          ...remote,
          ...local,
          estimateMinutes: local.estimateMinutes ?? remote.estimateMinutes,
          completionAckMinutes: local.completionAckMinutes ?? remote.completionAckMinutes,
          finishFromPaused: local.finishFromPaused ?? remote.finishFromPaused,
        }),
        local
      );
    }

    const keptIdleReturn =
      local.pendingIdleRecovery?.returnedAt &&
      remote.pendingIdleRecovery?.status === "pending" &&
      !remote.pendingIdleRecovery.returnedAt
        ? local.pendingIdleRecovery
        : undefined;

    if (local.estimateMinutes || local.completionAckMinutes || local.finishFromPaused || keptIdleReturn) {
      return applyPendingParentDeletes(
        {
          ...remote,
          estimateMinutes: local.estimateMinutes ?? remote.estimateMinutes,
          completionAckMinutes: local.completionAckMinutes ?? remote.completionAckMinutes,
          finishFromPaused: local.finishFromPaused ?? remote.finishFromPaused,
          ...(keptIdleReturn ? { pendingIdleRecovery: keptIdleReturn } : {}),
        },
        local
      );
    }
    return applyPendingParentDeletes(remote, local);
  });

  // Repair for rows left behind before id remaps were applied: a replayed
  // offline create reached the server, but its local copy kept the local id and
  // was billed again beside the server row. Drop that copy only when the server
  // row already holds the same hours, state, and notes. A note or pause added
  // while the create was on the wire can leave duration unchanged, and dropping
  // that local row would lose the edit.
  const replayKey = (session: Session) => `${session.startedAt}:${session.durationSeconds ?? 0}`;
  const remoteByReplay = new Map<string, Session[]>();
  for (const row of remoteSessions) {
    const key = replayKey(row);
    const list = remoteByReplay.get(key);
    if (list) list.push(row);
    else remoteByReplay.set(key, [row]);
  }
  const parked = new Set(getSyncEngine().getDeadLetters().map((op) => op.entityId));
  const sameNotes = (left: Session["notes"], right: Session["notes"]) => {
    const a = left ?? [];
    const b = right ?? [];
    if (a.length !== b.length) return false;
    return a.every(
      (note, index) =>
        note.id === b[index]?.id && note.text === b[index]?.text && note.timestamp === b[index]?.timestamp
    );
  };
  const isReplayedCopy = (session: Session) => {
    if (isRemoteId(session.id) || pendingUpdates.has(session.id) || parked.has(session.id) || session.unacked) {
      return false;
    }
    const matches = remoteByReplay.get(replayKey(session)) ?? [];
    return matches.some(
      (remote) =>
        (session.state ?? "confirmed") === (remote.state ?? "confirmed") &&
        !!session.paused === !!remote.paused &&
        sameNotes(session.notes, remote.notes)
    );
  };

  // Keep local-only sessions (including confirmed offline entries) until the
  // server list includes them. Dropping confirmed locals made time logs vanish.
  const pendingDeletes = getSyncEngine().getPendingDeletes("sessions");
  const localOnly = localSessions.filter(
    (session) =>
      !remoteIds.has(session.id) && !pendingDeletes.has(session.id) && !isReplayedCopy(session)
  );
  return [
    ...mergedRemote,
    ...localOnly.map((session) => applyPendingParentDeletes(session, session)),
  ].map(normalizeSession);
}

/**
 * A timer whose create reached the server, then the tab reloaded before the
 * local id was swapped. Duration can differ if the timer was paused in that
 * window, so start time is the match. Two server rows with the same start are
 * left alone.
 */
/** Same start, and the tasks do not prove these are two different timers. */
export function orphanStartCollides(local: Session, row: Session): boolean {
  if (row.startedAt !== local.startedAt) return false;
  if (!local.taskId || !row.taskId || local.taskId === row.taskId) return true;
  return !isRemoteId(local.taskId) || !isRemoteId(row.taskId);
}

export function matchOrphanLocalSession(local: Session, remote: Session[]): Session | null {
  if (isRemoteId(local.id)) return null;
  const matches = remote.filter((row) => orphanStartCollides(local, row));
  return matches.length === 1 ? matches[0] : null;
}

/** A complete read happens at least this often, whatever the counts say. */
export const FULL_SESSION_SYNC_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Re-read this much before the cursor. A row committed late with an earlier
 * `updated_at` than rows already seen would otherwise fall between two reads.
 */
export const SESSION_CURSOR_OVERLAP_MS = 5 * 60 * 1000;

/** Matches the server list ceiling. A successful complete read is never truncated. */
export const MAX_REMOTE_SESSIONS = 50_000;

export type RemoteSessions = {
  /** Every session the server holds, as far as this read can tell. */
  sessions: Session[];
  /** True when `sessions` is the server's complete list, read just now. */
  complete: boolean;
  /** When the read started (local clock). */
  startedAt: number;
};

/**
 * The server's sessions, read incrementally when the cache allows.
 *
 * Every load used to download every session the account ever logged, a
 * thousand at a time in sequence, so startup slowed as history grew. Sessions
 * are already cached locally, so normally only rows changed since the last
 * read (`sessionsCursor`, server clock) are fetched, together with the total
 * row count. The cache plus the changes must add up to that total; if not —
 * a session deleted on another device, a cache that lost rows — this falls
 * back to a complete read. So does a cache that has not been checked against
 * a complete read in a day, and a server that does not support delta reads.
 */
export async function fetchRemoteSessions(state: State): Promise<RemoteSessions> {
  const startedAt = Date.now();
  const deleted = getSyncEngine().getPendingDeletes("sessions");
  const cached = state.sessions.filter((s) => isRemoteId(s.id) && !deleted.has(s.id));
  const cursor = state.sessionsCursor;
  const checkedRecently =
    state.sessionsFullSyncAt !== undefined &&
    startedAt - state.sessionsFullSyncAt < FULL_SESSION_SYNC_MAX_AGE_MS;

  if (cursor !== undefined && checkedRecently && cached.length > 0) {
    const delta = await api.sessions.list({ updatedSince: Math.max(0, cursor - SESSION_CURSOR_OVERLAP_MS) });
    if (typeof delta.total !== "number" && !Array.isArray(delta.ids)) {
      // A server without delta support answered with the whole list.
      return { sessions: (delta.sessions ?? []).map(normalizeSession), complete: true, startedAt };
    }
    const byId = new Map(cached.map((s) => [s.id, s]));
    for (const row of delta.sessions ?? []) byId.set(row.id, normalizeSession(row));
    // A matching count is not enough: one session deleted elsewhere and one
    // created elsewhere leaves the total unchanged and the deleted row cached.
    const idsMatch = Array.isArray(delta.ids)
      ? delta.ids.length === byId.size && delta.ids.every((id) => byId.has(id))
      : byId.size === delta.total;
    if (idsMatch) {
      return { sessions: Array.from(byId.values()), complete: false, startedAt };
    }
  }

  const { sessions } = await api.sessions.list();
  return { sessions: (sessions ?? []).map(normalizeSession), complete: true, startedAt };
}

/**
 * After a complete read, drop cached sessions the server no longer has: they
 * were deleted on another device. They used to stay in the cache, and in the
 * reports, forever. Never dropped: local rows not created yet, rows with a
 * queued or parked write, and anything written in the last minute (its create
 * may have landed after the read began). The open timer is not kept just
 * because it is active: a discard on another device has to drop it too.
 */
export function dropDeletedElsewhere(merged: Session[], remote: RemoteSessions, _activeId?: string | null): Session[] {
  void _activeId;
  if (!remote.complete) return merged;
  const remoteIds = new Set(remote.sessions.map((s) => s.id));
  const engine = getSyncEngine();
  const pending = engine.getPendingUpdates("sessions");
  const parked = new Set(engine.getDeadLetters().map((op) => op.entityId));
  const recent = remote.startedAt - 60_000;
  return merged.filter(
    (s) =>
      !isRemoteId(s.id) ||
      remoteIds.has(s.id) ||
      pending.has(s.id) ||
      parked.has(s.id) ||
      (s.updatedAt ?? 0) >= recent
  );
}

/** Cursor bookkeeping for a successful read. */
export function sessionSyncMarks(remote: RemoteSessions): Partial<State> {
  const newest = remote.sessions.reduce((max, s) => Math.max(max, s.updatedAt ?? 0), 0);
  return {
    ...(newest > 0 ? { sessionsCursor: newest } : {}),
    ...(remote.complete ? { sessionsFullSyncAt: remote.startedAt } : {}),
  };
}
