/**
 * The write path: every create/update/delete goes through `writeEntity`, in
 * an ordered lane per entity type, and the optimistic helpers built on it.
 */

import { isOnline } from "../desktop";
import { api, isNetworkError } from "../supabase";
import { getSyncEngine } from "../sync-engine";
import type { Session } from "../types";
import { isRemoteId, normalizeSession, remapStoreIds } from "./model";
import type { GetState, SetState, State, SyncAction, SyncEntity } from "./types";

let ackStore: { set: SetState; get: GetState } | null = null;

/** Lets session writes mark a row unacked without importing the store. */
export function bindSessionAckStore(set: SetState, get: GetState) {
  ackStore = { set, get };
}

function sessionMatches(session: Session, id: string) {
  const targetId = resolveSessionId(id);
  return session.id === id || session.id === targetId || resolveSessionId(session.id) === targetId;
}

/** Remember that this row has a local edit the server has not stored yet. */
export function markSessionUnacked(id: string) {
  if (!ackStore) return;
  const { set, get } = ackStore;
  set({
    sessions: get().sessions.map((session) =>
      sessionMatches(session, id) ? { ...session, unacked: true } : session
    ),
  });
}

/** Drop the local ack flag once this edit is on the server, unless a newer edit replaced it. */
export function clearSessionUnacked(id: string, updatedAt?: number) {
  if (!ackStore) return;
  const { set, get } = ackStore;
  set({
    sessions: get().sessions.map((session) => {
      if (!sessionMatches(session, id) || !session.unacked) return session;
      if (updatedAt != null && session.updatedAt !== updatedAt) return session;
      const next = { ...session };
      delete next.unacked;
      delete next.deletedNoteIds;
      return next;
    }),
  });
}

function withoutLocalSessionFields(payload: Record<string, unknown>) {
  if (!("unacked" in payload) && !("deletedNoteIds" in payload)) return payload;
  const { unacked: _unacked, deletedNoteIds: _deletedNoteIds, ...rest } = payload;
  return rest;
}

const PARENT_FIELDS: Partial<Record<SyncEntity, Array<{ field: string; parent: SyncEntity }>>> = {
  projects: [{ field: "clientId", parent: "clients" }],
  tasks: [{ field: "projectId", parent: "projects" }],
  sessions: [
    { field: "taskId", parent: "tasks" },
    { field: "projectId", parent: "projects" },
  ],
};

/** Swap local parent ids for the server ids the sync engine already minted. */
function resolveParentIds(entity: SyncEntity, payload: Record<string, unknown>) {
  const fields = PARENT_FIELDS[entity];
  if (!fields) return payload;
  const engine = getSyncEngine();
  let next = payload;
  for (const { field, parent } of fields) {
    const value = next[field];
    if (typeof value !== "string" || !value) continue;
    const resolved = engine.resolveId(parent, value);
    if (resolved !== value) next = { ...next, [field]: resolved };
  }
  return next;
}

/**
 * A create still waiting on its parent cannot go out yet. The server rejects a
 * local task or project id, and a reconnect can start a timer before that
 * parent's create has been remapped.
 */
function blockedOnLocalParent(entity: SyncEntity, payload: Record<string, unknown>) {
  const fields = PARENT_FIELDS[entity];
  if (!fields) return false;
  const engine = getSyncEngine();
  return fields.some(({ field, parent }) => {
    const value = payload[field];
    if (typeof value !== "string" || !value || isRemoteId(value)) return false;
    return engine.hasPendingCreate(parent, value) || engine.hasPending(parent, value);
  });
}

/** Push a mutation onto the offline sync queue (replayed when back online). */
export function queueMutation(
  entity: SyncEntity,
  action: SyncAction,
  entityId: string,
  payload: Record<string, unknown>
) {
  const body =
    action === "create" && typeof payload.clientKey !== "string"
      ? { ...payload, clientKey: entityId }
      : payload;
  getSyncEngine().enqueue({ entity, action, entityId, payload: body });
}

/** True only when the session row itself is gone, not when a linked task or project is. */
export function isMissingSessionError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  const lower = msg.toLowerCase();
  if (/\b(task|project|client)s?\b/.test(lower) && lower.includes("not found")) return false;
  return (
    lower.includes("session not found") ||
    lower.includes("pgrst116") ||
    lower.includes("no rows returned") ||
    lower.includes("multiple or no rows") ||
    lower === "http 404" ||
    lower.startsWith("http 404 ")
  );
}

export function handleSessionApiError(
  id: string,
  error: unknown,
  defaultMessage: string,
  set: (patch: Partial<State>) => void,
  get: () => State
) {
  const msg = error instanceof Error ? error.message : String(error);
  if (isMissingSessionError(error)) {
    const active = get().activeSessionId;
    const pendingIdle = get().pendingIdleRecoverySessionId;
    const gone = (value: string | null) =>
      !!value && (value === id || resolveSessionId(value) === id || resolveSessionId(id) === value);
    set({
      sessions: get().sessions.filter((s: Session) => s.id !== id && resolveSessionId(s.id) !== id),
      ...(gone(active) ? { activeSessionId: null } : {}),
      ...(gone(pendingIdle) ? { pendingIdleRecoverySessionId: null } : {}),
      error: "Session not found on server. Cleared locally.",
    });
  } else {
    set({ error: msg || defaultMessage });
  }
}

/**
 * The one write path for clients, projects, tasks and sessions. Every write
 * lands in exactly one of four places:
 *
 * - **Send now.** Online, and nothing is queued for this row. Returns the
 *   server's response.
 * - **Queue.** Offline, the server can't be reached, an earlier write for
 *   this row is still queued (sending this one first would let the older one
 *   land last), or a parent create has not been remapped yet. Returns `null`.
 * - **Fold into the queued create.** A local row whose create hasn't gone out
 *   yet. The sync engine merges the patch into the create, or cancels both on
 *   delete. Sending it directly would hit the server with a local id it has
 *   never seen ("Invalid task ID"). Returns `null`.
 * - **Skip.** A local row with no queued create exists only on this device
 *   until its create is sent. Returns `null`.
 *
 * Callers apply their own local state change when this returns `null`. That
 * cannot race the id remap: a remap waits on a network response, and the
 * caller's continuation runs as a microtask before any of that.
 */
export async function writeEntity<T>(
  entity: SyncEntity,
  action: SyncAction,
  id: string,
  payload: Record<string, unknown>
): Promise<T | null> {
  if (entity === "sessions") payload = withoutLocalSessionFields(payload);
  payload = resolveParentIds(entity, payload);
  if (action === "create" && typeof payload.clientKey !== "string") {
    payload = { ...payload, clientKey: id };
  }
  const engine = getSyncEngine();
  // The engine may already hold the server id for a row the store still knows
  // by its local one (the remap reaches the store when the flush ends). A
  // create for such a row already landed, so it becomes an update.
  const target = engine.resolveId(entity, id);
  if (action === "create" && target !== id) action = "update";
  const queued = engine.hasPending(entity, target);
  const waitingOnParent = action !== "delete" && blockedOnLocalParent(entity, payload);

  if (action !== "create" && !isRemoteId(target) && !queued) return null;

  if (isOnline() && !queued && !waitingOnParent) {
    // Creates wait for the server id before the row is shown, so a reload
    // during the request either finds the new row or never had it. Updates and
    // deletes are already on screen, and tasks, projects and clients are not
    // cached, so the write has to be in the queue before it goes out.
    if (action === "update" || action === "delete") {
      engine.beginDirectWrite(entity, action, target, payload);
      try {
        const result =
          action === "update"
            ? ((await api[entity].update(target, payload)) as T)
            : ((await api[entity].delete(target)) as T);
        engine.finishDirectWrite("sent");
        return result;
      } catch (error) {
        // Never reached the server, so nothing was rejected: keep the queued copy.
        if (!isNetworkError(error)) {
          engine.finishDirectWrite("refused");
          throw error;
        }
        engine.finishDirectWrite("unreachable");
        return null;
      }
    }
    try {
      const { id: _localId, ...body } = payload;
      return (await api[entity].create(body)) as T;
    } catch (error) {
      // Never reached the server, so nothing was rejected: queue it instead.
      if (!isNetworkError(error)) throw error;
    }
  }

  queueMutation(entity, action, target, payload);
  return null;
}

/**
 * One write lane per entity type. Actions update the screen first and persist
 * afterwards, so two quick clicks (pause, resume) can both be on the wire at
 * once. The edge functions keep whichever write lands last, so a later write
 * must never overtake an earlier one: each lane sends one request at a time,
 * in the order the actions ran.
 */
export const writeLanes: Record<SyncEntity, Promise<unknown>> = {
  clients: Promise.resolve(),
  projects: Promise.resolve(),
  tasks: Promise.resolve(),
  sessions: Promise.resolve(),
};

export function serialWrite<T>(entity: SyncEntity, run: () => Promise<T>): Promise<T> {
  const next = writeLanes[entity].then(run, run);
  writeLanes[entity] = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

/** Resolves once every write already started for this entity type has settled. */
export function settleWrites(entity: SyncEntity): Promise<void> {
  return writeLanes[entity].then(() => undefined);
}

/**
 * Local id → server id for timers whose create was sent directly rather than
 * queued. A timer is on screen before its create returns, so a pause clicked
 * in that window is issued against the local id. It waits in the session lane
 * behind the create and has to go out under the id the server minted.
 * (Queued creates are remapped by the sync engine instead; see `resolveId`.)
 */
export const sessionAliases = new Map<string, string>();

export function resolveSessionId(id: string): string {
  const aliased = sessionAliases.get(id);
  if (aliased) return aliased;
  // Queued creates remap through the sync engine. The store row may already
  // carry the server id while a caller still holds the local one.
  return getSyncEngine().resolveId("sessions", id);
}

/** Persist a session patch in the session lane, under the server id if one is known. */
type SessionWritePatch = Omit<Partial<Session>, "endedAt" | "frozenAt" | "finishFromPaused"> & {
  endedAt?: number | null;
  frozenAt?: number | null;
  finishFromPaused?: boolean | null;
};

export async function persistSessionPatch(id: string, patch: SessionWritePatch) {
  const stamped = { ...patch, updatedAt: patch.updatedAt ?? Date.now() };
  markSessionUnacked(id);
  const remote = await serialWrite("sessions", () =>
    writeEntity("sessions", "update", resolveSessionId(id), stamped as Record<string, unknown>)
  );
  // A queued write is still unacked. Only a server response means this edit landed.
  if (remote) clearSessionUnacked(id, stamped.updatedAt);
}

/**
 * Undo an optimistic session patch the server refused, unless something newer
 * already changed those fields (a later action's own write is then in charge).
 */
export function rollbackSessionPatch(
  id: string,
  patch: SessionWritePatch,
  previous: Session,
  set: (patch: Partial<State>) => void,
  get: () => State
) {
  const targetId = resolveSessionId(id);
  const keys = Object.keys(patch) as (keyof Session)[];
  set({
    sessions: get().sessions.map((s) => {
      if (s.id !== id && s.id !== targetId) return s;
      const unchanged = keys.every((key) => {
        // A null clear deletes the local field. Comparing that missing value
        // to null used to skip the rollback, so a refused resume stayed running.
        if (
          (key === "endedAt" || key === "frozenAt" || key === "finishFromPaused") &&
          patch[key] == null
        ) {
          return s[key] == null;
        }
        return s[key] === patch[key as keyof SessionWritePatch];
      });
      if (!unchanged) return s;
      const restored = { ...s } as Record<string, unknown>;
      for (const key of keys) {
        if (key in previous) restored[key] = previous[key];
        else delete restored[key];
      }
      return restored as unknown as Session;
    }),
  });
}

/**
 * The common shape of a timer action: show the change now, persist it in the
 * session lane, and take it back if the server refuses it. A network failure is
 * not a refusal — `writeEntity` queues those — so the screen only reverts when
 * the server actually said no.
 *
 * `clearActive` also closes the timer locally (stop, save as draft); a refused
 * write reopens it.
 */
export async function applySessionPatch(
  id: string,
  patch: SessionWritePatch,
  failureMessage: string,
  set: (patch: Partial<State>) => void,
  get: () => State,
  options: { clearActive?: boolean } = {}
): Promise<boolean> {
  const previous = get().sessions.find((s) => sessionMatches(s, id));
  // Merge keeps a local row only when its updatedAt is newer than the server's.
  // Timer actions used to leave that stamp unchanged, so a reload before the
  // write landed put the older server row back on screen.
  const stamped = { ...patch, updatedAt: Date.now(), unacked: true as const };
  set({
    error: null,
    sessions: get().sessions.map((s) => {
      if (!sessionMatches(s, id)) return s;
      const next = { ...s, ...stamped } as Session;
      if ("endedAt" in stamped && stamped.endedAt == null) delete next.endedAt;
      if ("frozenAt" in stamped && stamped.frozenAt == null) delete next.frozenAt;
      if ("finishFromPaused" in stamped && stamped.finishFromPaused == null) delete next.finishFromPaused;
      return next;
    }),
    ...(options.clearActive ? { activeSessionId: null } : {}),
  });
  try {
    await persistSessionPatch(id, stamped);
    return true;
  } catch (error) {
    if (previous) {
      rollbackSessionPatch(id, stamped, previous, set, get);
      const targetId = resolveSessionId(id);
      if (options.clearActive && get().activeSessionId === null && get().sessions.some((s) => s.id === targetId)) {
        set({ activeSessionId: targetId });
      }
    }
    handleSessionApiError(resolveSessionId(id), error, failureMessage, set, get);
    return false;
  }
}

/**
 * The server minted its own id for a timer that was already on screen under a
 * local one. Swap every reference over, keeping the local fields: anything the
 * user did while the create was in flight is newer than the create's echo.
 */
export function adoptServerSessionId(
  localId: string,
  server: Session,
  set: (patch: Partial<State>) => void,
  get: () => State
) {
  if (server.id === localId) return;
  sessionAliases.set(localId, server.id);
  const state = get();
  const current = state.sessions.find((s) => s.id === localId);
  const remapped = remapStoreIds(state, { entity: "sessions", localId, remoteId: server.id });
  if (current && remapped.sessions) {
    remapped.sessions = remapped.sessions.map((s) =>
      s.id === server.id ? normalizeSession({ ...server, ...current, id: server.id }) : s
    );
  }
  set(remapped);
}

/**
 * Apply a row change on screen now, persist it in the entity's lane, and put
 * the row back if the server refuses the write. Returns what the server sent
 * back, or null when the write was queued or skipped.
 */
export async function optimisticRowWrite<T extends { id: string }>(
  entity: "tasks" | "projects" | "clients",
  id: string,
  apply: (rows: T[]) => T[],
  write: () => Promise<T | null>,
  failureMessage: string,
  set: (patch: Partial<State>) => void,
  get: () => State
): Promise<T | null> {
  const rowsOf = () => get()[entity] as unknown as T[];
  const previous = rowsOf().find((row) => row.id === id);
  const previousIndex = rowsOf().findIndex((row) => row.id === id);
  set({ error: null, [entity]: apply(rowsOf()) } as Partial<State>);
  try {
    return await serialWrite(entity, write);
  } catch (error) {
    if (previous) {
      const rows = rowsOf();
      const restored = rows.some((row) => row.id === id)
        ? rows.map((row) => (row.id === id ? previous : row))
        : [...rows.slice(0, previousIndex), previous, ...rows.slice(previousIndex)];
      set({ [entity]: restored } as Partial<State>);
    }
    set({ error: error instanceof Error ? error.message : failureMessage });
    throw error;
  }
}

/** Forget local→server timer ids. On sign-out, with the rest of the account. */
export function clearSessionAliases() {
  sessionAliases.clear();
}
