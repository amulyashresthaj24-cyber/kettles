import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "../types";
import type { State } from "./types";

const pendingDeletes = new Map<string, Set<string>>();
const list = vi.fn();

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
    getPendingUpdates: () => new Map(),
    getPendingDeletes: (entity: string) => deletesFor(entity),
    getDeadLetters: () => [],
  }),
}));

vi.mock("../supabase", () => ({
  api: {
    sessions: {
      list: (...args: unknown[]) => list(...args),
    },
  },
}));

import {
  FULL_SESSION_SYNC_MAX_AGE_MS,
  SESSION_CURSOR_OVERLAP_MS,
  fetchRemoteSessions,
  matchOrphanLocalSession,
  orphanStartCollides,
} from "./session-sync";

const NOW = Date.UTC(2026, 11, 23, 12, 0, 0);
const REMOTE = "11111111-2222-3333-4444-555555555555";
const OTHER = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

function session(overrides: Partial<Session> = {}): Session {
  return {
    id: REMOTE,
    taskId: "t",
    projectId: "p",
    billable: true,
    startedAt: NOW - 60_000,
    durationSeconds: 30,
    paused: false,
    state: "confirmed",
    isDraft: false,
    notes: [],
    endedAt: NOW,
    updatedAt: NOW - 1_000,
    ...overrides,
  } as Session;
}

function state(overrides: Partial<State> = {}): State {
  return {
    sessions: [session()],
    sessionsCursor: NOW - 10_000,
    sessionsFullSyncAt: NOW - 60_000,
    ...overrides,
  } as State;
}

describe("fetchRemoteSessions", () => {
  beforeEach(() => {
    list.mockReset();
    pendingDeletes.clear();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  it("uses a delta read when the cache still matches the server total", async () => {
    list.mockResolvedValueOnce({ sessions: [], total: 1 });
    const remote = await fetchRemoteSessions(state());
    expect(list).toHaveBeenCalledWith({
      updatedSince: NOW - 10_000 - SESSION_CURSOR_OVERLAP_MS,
    });
    expect(remote.complete).toBe(false);
    expect(remote.sessions.map((s) => s.id)).toEqual([REMOTE]);
    vi.useRealTimers();
  });

  it("uses a delta read when the cache ids still match the server", async () => {
    list.mockResolvedValueOnce({ sessions: [], total: 1, ids: [REMOTE] });
    const remote = await fetchRemoteSessions(state());
    expect(remote.complete).toBe(false);
    expect(remote.sessions.map((s) => s.id)).toEqual([REMOTE]);
    vi.useRealTimers();
  });

  it("falls back to a full read when a delete and a create leave the total unchanged", async () => {
    list
      .mockResolvedValueOnce({
        sessions: [session({ id: OTHER, updatedAt: NOW })],
        total: 1,
        ids: [OTHER],
      })
      .mockResolvedValueOnce({
        sessions: [session({ id: OTHER })],
      });
    const remote = await fetchRemoteSessions(state());
    expect(list).toHaveBeenCalledTimes(2);
    expect(remote.complete).toBe(true);
    expect(remote.sessions.map((s) => s.id)).toEqual([OTHER]);
    vi.useRealTimers();
  });

  it("treats a delta response without a total as the complete list", async () => {
    list.mockResolvedValueOnce({ sessions: [session({ durationSeconds: 12 })] });
    const remote = await fetchRemoteSessions(state());
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith({
      updatedSince: NOW - 10_000 - SESSION_CURSOR_OVERLAP_MS,
    });
    expect(remote.complete).toBe(true);
    expect(remote.sessions[0].durationSeconds).toBe(12);
    vi.useRealTimers();
  });

  it("falls back to a full read when the delta total no longer matches the cache", async () => {
    list
      .mockResolvedValueOnce({ sessions: [], total: 2 })
      .mockResolvedValueOnce({
        sessions: [session(), session({ id: OTHER })],
      });
    const remote = await fetchRemoteSessions(state());
    expect(remote.complete).toBe(true);
    expect(remote.sessions.map((s) => s.id).sort()).toEqual([REMOTE, OTHER].sort());
    vi.useRealTimers();
  });

  it("matches a local timer to the server row with the same start", () => {
    const local = session({ id: "localtimer1", durationSeconds: 45, state: "paused" });
    expect(matchOrphanLocalSession(local, [session({ durationSeconds: 0 })])?.id).toBe(REMOTE);
    expect(
      matchOrphanLocalSession(local, [session({ durationSeconds: 0 }), session({ id: OTHER, startedAt: NOW - 60_000 })])
    ).toBeNull();
  });

  it("does not treat a different remote task with the same start as the same timer", () => {
    const local = session({
      id: "localtimer1",
      taskId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
      startedAt: NOW - 60_000,
    });
    expect(
      orphanStartCollides(
        local,
        session({ taskId: "ffffffff-1111-2222-3333-444444444444", startedAt: NOW - 60_000 })
      )
    ).toBe(false);
  });

  it("does a full read when the last complete check is older than a day", async () => {
    list.mockResolvedValueOnce({ sessions: [session()] });
    const remote = await fetchRemoteSessions(
      state({ sessionsFullSyncAt: NOW - FULL_SESSION_SYNC_MAX_AGE_MS - 1 })
    );
    expect(list).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledWith();
    expect(remote.complete).toBe(true);
    vi.useRealTimers();
  });
});
