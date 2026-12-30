import { beforeEach, describe, expect, it, vi } from "vitest";

const pendingDeletes = new Map<string, Set<string>>();
const pendingUpdates = new Map<string, Record<string, unknown>>();
const pendingCreates = new Set<string>();
const pendingIds = new Set<string>();

function deletesFor(entity: string) {
  let set = pendingDeletes.get(entity);
  if (!set) {
    set = new Set();
    pendingDeletes.set(entity, set);
  }
  return set;
}

vi.mock("../sync-engine", () => ({
  getSyncEngine: () => ({
    getPendingDeletes: (entity: string) => deletesFor(entity),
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
    deletesFor("clients").add(REMOTE);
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

  it("hides tasks whose project delete is still queued", () => {
    const projectId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    deletesFor("projects").add(projectId);
    const merged = mergeRemoteRows(
      "tasks",
      [{ id: REMOTE, title: "On server", projectId }],
      []
    );
    expect(merged).toEqual([]);
  });

  it("restores a queued create that a reload dropped from memory", () => {
    pendingCreates.add(LOCAL);
    pendingUpdates.set(LOCAL, { title: "Created offline", projectId: null });
    const merged = mergeRemoteRows("tasks", [{ id: REMOTE, title: "On server" }], []);
    expect(merged).toEqual([
      { id: REMOTE, title: "On server" },
      { id: LOCAL, title: "Created offline", projectId: null },
    ]);
  });

  it("does not restore a queued task whose project delete is still queued", () => {
    const projectId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    deletesFor("projects").add(projectId);
    pendingCreates.add(LOCAL);
    pendingUpdates.set(LOCAL, { title: "Created offline", projectId });
    const merged = mergeRemoteRows("tasks", [], []);
    expect(merged).toEqual([]);
  });

  it("clears a client link while that client delete is still queued", () => {
    const clientId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    deletesFor("clients").add(clientId);
    const merged = mergeRemoteRows(
      "projects",
      [{ id: REMOTE, name: "Acme", clientId }],
      []
    );
    expect(merged).toEqual([{ id: REMOTE, name: "Acme" }]);
  });
});
