import { describe, expect, it, vi } from "vitest";
import type { Session } from "../types";
import type { State } from "./types";

vi.mock("../desktop", () => ({
  isOnline: () => true,
}));
vi.mock("../supabase", () => ({
  api: {},
  isNetworkError: () => false,
}));
const remapped = new Map<string, string>();

vi.mock("../sync-engine", () => ({
  getSyncEngine: () => ({
    enqueue: () => {},
    hasPendingCreate: () => false,
    hasPending: () => false,
    resolveId: (_entity: string, id: string) => remapped.get(id) ?? id,
  }),
}));

import { handleSessionApiError, resolveSessionId, sessionAliases } from "./writes";

const LOCAL = "k3j4h5g6f7d8s9a0";
const REMOTE = "11111111-2222-3333-4444-555555555555";
const OTHER = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

function session(id: string): Session {
  return {
    id,
    taskId: "t",
    projectId: "p",
    billable: true,
    startedAt: 1,
    durationSeconds: 10,
    paused: false,
    state: "running",
    isDraft: false,
    notes: [],
  } as Session;
}

function harness(initial: Partial<State>) {
  let current = {
    sessions: [],
    activeSessionId: null,
    pendingIdleRecoverySessionId: null,
    error: null,
    ...initial,
  } as State;
  return {
    get: () => current,
    set: (patch: Partial<State>) => {
      current = { ...current, ...patch };
    },
    snapshot: () => current,
  };
}

describe("handleSessionApiError", () => {
  it("clears the missing session and the matching active timer", () => {
    const store = harness({
      sessions: [session(REMOTE), session(OTHER)],
      activeSessionId: REMOTE,
      pendingIdleRecoverySessionId: REMOTE,
    });
    handleSessionApiError(REMOTE, new Error("404 not found"), "Failed", store.set, store.get);
    expect(store.snapshot().sessions.map((s) => s.id)).toEqual([OTHER]);
    expect(store.snapshot().activeSessionId).toBeNull();
    expect(store.snapshot().pendingIdleRecoverySessionId).toBeNull();
    expect(store.snapshot().error).toBe("Session not found on server. Cleared locally.");
  });

  it("leaves a different open timer alone", () => {
    const store = harness({
      sessions: [session(REMOTE), session(OTHER)],
      activeSessionId: OTHER,
      pendingIdleRecoverySessionId: OTHER,
    });
    handleSessionApiError(REMOTE, new Error("PGRST116"), "Failed", store.set, store.get);
    expect(store.snapshot().activeSessionId).toBe(OTHER);
    expect(store.snapshot().pendingIdleRecoverySessionId).toBe(OTHER);
  });

  it("clears the active timer when the missing id is the remapped local alias", () => {
    sessionAliases.set(LOCAL, REMOTE);
    const store = harness({
      sessions: [session(REMOTE)],
      activeSessionId: LOCAL,
      pendingIdleRecoverySessionId: LOCAL,
    });
    handleSessionApiError(REMOTE, new Error("no rows returned"), "Failed", store.set, store.get);
    sessionAliases.delete(LOCAL);
    expect(store.snapshot().sessions).toEqual([]);
    expect(store.snapshot().activeSessionId).toBeNull();
    expect(store.snapshot().pendingIdleRecoverySessionId).toBeNull();
  });

  it("keeps the session and records the error when the failure is not a missing row", () => {
    const store = harness({
      sessions: [session(REMOTE)],
      activeSessionId: REMOTE,
    });
    handleSessionApiError(REMOTE, new Error("500 boom"), "Failed to pause", store.set, store.get);
    expect(store.snapshot().sessions).toHaveLength(1);
    expect(store.snapshot().activeSessionId).toBe(REMOTE);
    expect(store.snapshot().error).toBe("500 boom");
  });
});

describe("resolveSessionId", () => {
  it("follows a queued create remap the sync engine already minted", () => {
    remapped.set(LOCAL, REMOTE);
    expect(resolveSessionId(LOCAL)).toBe(REMOTE);
    remapped.delete(LOCAL);
    expect(resolveSessionId(LOCAL)).toBe(LOCAL);
  });
});
