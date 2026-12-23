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

export function mergeRemoteRows<T extends { id: string }>(
  entity: Exclude<SyncEntity, "sessions">,
  remote: T[],
  local: T[]
): T[] {
  const engine = getSyncEngine();
  const deleted = engine.getPendingDeletes(entity);
  const pending = engine.getPendingUpdates(entity);
  const remoteIds = new Set<string>();
  const merged: T[] = [];

  for (const row of remote) {
    if (deleted.has(row.id)) continue;
    remoteIds.add(row.id);
    const patch = pending.get(row.id);
    merged.push(patch ? ({ ...row, ...patch } as T) : row);
  }

  for (const row of local) {
    if (remoteIds.has(row.id) || deleted.has(row.id)) continue;
    // A local id is a row the server has never listed. A remote id that is
    // missing from this read was deleted elsewhere, unless a write for it is
    // still queued (create remap in flight, or an update the list raced).
    const keepLocal =
      !isRemoteId(row.id) ||
      engine.hasPendingCreate(entity, row.id) ||
      engine.hasPending(entity, row.id);
    if (keepLocal) merged.push(row);
  }

  return merged;
}
