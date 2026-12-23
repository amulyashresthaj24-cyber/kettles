import { beforeEach, describe, expect, it, vi } from "vitest";

const pendingDeletes = new Set<string>();
const pendingUpdates = new Map<string, Record<string, unknown>>();
const pendingCreates = new Set<string>();
const pendingIds = new Set<string>();

vi.mock("../sync-engine", () => ({
  getSyncEngine: () => ({
    getPendingDeletes: () => pendingDeletes,
    getPendingUpdates: () => pendingUpdates,
    hasPendingCreate: (_entity: string, id: string) => pendingCreates.has(id),
    hasPending: (_entity: string, id: string) => pendingIds.has(id),
  }),
}));

import { mergeRemoteRows } from "./entity-sync";

const REMOTE = "11111111-2222-3333-4444-555555555555";
const LOCAL = "localtask1";

beforeEach(() => {
  pendingDeletes.clear();
  pendingUpdates.clear();
  pendingCreates.clear();
  pendingIds.clear();
});

describe("mergeRemoteRows", () => {
  it("keeps a local-only create the server list does not include yet", () => {
    const merged = mergeRemoteRows(
      "tasks",
      [{ id: REMOTE, title: "On server" }],
      [
        { id: REMOTE, title: "On server" },
        { id: LOCAL, title: "Created offline" },
      ]
    );
    expect(merged.map((row) => row.id)).toEqual([REMOTE, LOCAL]);
  });

  it("overlays a queued patch onto the matching server row", () => {
    pendingUpdates.set(REMOTE, { title: "Edited offline" });
    const merged = mergeRemoteRows(
      "projects",
      [{ id: REMOTE, title: "Stale" }],
      [{ id: REMOTE, title: "Edited offline" }]
    );
    expect(merged).toEqual([{ id: REMOTE, title: "Edited offline" }]);
  });

  it("drops a remote row that is queued for delete", () => {
    pendingDeletes.add(REMOTE);
    const merged = mergeRemoteRows("clients", [{ id: REMOTE, name: "Acme" }], [{ id: REMOTE, name: "Acme" }]);
    expect(merged).toEqual([]);
  });

  it("drops a remote id the server no longer lists", () => {
    const merged = mergeRemoteRows(
      "tasks",
      [],
      [{ id: REMOTE, title: "Deleted elsewhere" }]
    );
    expect(merged).toEqual([]);
  });

  it("keeps a remote id that still has a queued write", () => {
    pendingIds.add(REMOTE);
    const merged = mergeRemoteRows(
      "tasks",
      [],
      [{ id: REMOTE, title: "Write in flight" }]
    );
    expect(merged).toEqual([{ id: REMOTE, title: "Write in flight" }]);
  });
});
