/**
 * Merge a server list of clients, projects or tasks with the local cache.
 *
 * Sessions already keep local-only rows across a reload. Tasks, projects and
 * clients used to be replaced wholesale, so an offline create vanished from
 * the screen whenever the pre-load flush did not drain.
 */

import { getSyncEngine } from "../sync-engine";
import { isRemoteId } from "./model";
import type { SyncEntity } from "./types";

function projectIdOf(row: { id: string }): string | null {
  const projectId = (row as { projectId?: string | null }).projectId;
  return projectId || null;
}

function clientIdOf(row: { id: string }): string | null {
  const clientId = (row as { clientId?: string | null }).clientId;
  return clientId || null;
}

function unlinkPendingClient<T extends { id: string }>(
  entity: Exclude<SyncEntity, "sessions">,
  row: T,
  pendingClients: Set<string>
): T {
  if (entity !== "projects") return row;
  const clientId = clientIdOf(row);
  if (!clientId || !pendingClients.has(clientId)) return row;
  const next = { ...row };
  delete (next as { clientId?: string | null }).clientId;
  return next;
}

export function mergeRemoteRows<T extends { id: string }>(
  entity: Exclude<SyncEntity, "sessions">,
  remote: T[],
  local: T[]
): T[] {
  const engine = getSyncEngine();
  const deleted = engine.getPendingDeletes(entity);
  const pending = engine.getPendingUpdates(entity);
  const pendingProjects = entity === "tasks" ? engine.getPendingDeletes("projects") : new Set<string>();
  const pendingClients = entity === "projects" ? engine.getPendingDeletes("clients") : new Set<string>();
  const remoteIds = new Set<string>();
  const merged: T[] = [];

  for (const row of remote) {
    if (deleted.has(row.id)) continue;
    // A queued project delete has not cascaded on the server yet. Keep those
    // tasks off the screen, matching the local delete.
    if (entity === "tasks") {
      const projectId = projectIdOf(row);
      if (projectId && pendingProjects.has(projectId)) continue;
    }
    remoteIds.add(row.id);
    const patch = pending.get(row.id);
    const next = patch ? ({ ...row, ...patch } as T) : row;
    merged.push(unlinkPendingClient(entity, next, pendingClients));
  }

  for (const row of local) {
    if (remoteIds.has(row.id) || deleted.has(row.id)) continue;
    if (entity === "tasks") {
      const projectId = projectIdOf(row);
      if (projectId && pendingProjects.has(projectId)) continue;
    }
    // A local id is a row the server has never listed. A remote id that is
    // missing from this read was deleted elsewhere, unless a write for it is
    // still queued (create remap in flight, or an update the list raced).
    const keepLocal =
      !isRemoteId(row.id) ||
      engine.hasPendingCreate(entity, row.id) ||
      engine.hasPending(entity, row.id);
    if (keepLocal) merged.push(unlinkPendingClient(entity, row, pendingClients));
  }

  // Tasks, projects and clients are not cached across a reload. A create still
  // in the queue has to come back from that queue, or the row vanishes until
  // the next successful load even though the write is still waiting to send.
  const mergedIds = new Set(merged.map((row) => row.id));
  pending.forEach((payload, id) => {
    if (mergedIds.has(id) || deleted.has(id) || !engine.hasPendingCreate(entity, id)) return;
    const row = { ...payload, id } as T;
    if (entity === "tasks") {
      const projectId = projectIdOf(row);
      if (projectId && pendingProjects.has(projectId)) return;
    }
    merged.push(unlinkPendingClient(entity, row, pendingClients));
    mergedIds.add(id);
  });

  return merged;
}
