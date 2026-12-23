import { describe, expect, it, vi } from "vitest";
import type { Project, Session } from "../types";

// session-sync reads pending writes from the sync engine; give it an empty one.
const pendingUpdates = new Map<string, Record<string, unknown>>();
const pendingDeletes = new Set<string>();
vi.mock("../sync-engine", () => ({
  getSyncEngine: () => ({
    getPendingUpdates: () => pendingUpdates,
    getPendingDeletes: () => pendingDeletes,
    getDeadLetters: () => [],
  }),
}));
vi.mock("../supabase", () => ({ api: {} }));

import {
  STALE_RUNNING_THRESHOLD_MS,
  freezeStaleRunning,
  isRemoteId,
  reconcileSessionTasks,
  normalizeSession,
  projectWithPatch,
  withTaskDisplayFallbacks,
} from "./model";
import { mergeSessionLists } from "./session-sync";

const NOW = Date.UTC(2026, 5, 1, 12, 0, 0);
const REMOTE = "11111111-2222-3333-4444-555555555555";

function session(overrides: Partial<Session> = {}): Session {
  return {
    id: REMOTE,
    taskId: "t",
    projectId: "p",
    billable: true,
    startedAt: NOW - 60_000,
    durationSeconds: 0,
    paused: false,
    state: "running",
    isDraft: false,
    notes: [],
    ...overrides,
  } as Session;
}

describe("isRemoteId", () => {
  it("tells server uuids from local ids", () => {
    expect(isRemoteId(REMOTE)).toBe(true);
    expect(isRemoteId("k3j4h5g6f7d8s9a0")).toBe(false);
  });
});

describe("normalizeSession", () => {
  it("derives state from legacy flags", () => {
    expect(normalizeSession(session({ state: undefined, endedAt: NOW })).state).toBe("confirmed");
    expect(normalizeSession(session({ state: undefined, paused: true })).state).toBe("paused");
    expect(normalizeSession(session({ state: undefined })).state).toBe("running");
  });

  it("marks a session without a task as a draft", () => {
    expect(normalizeSession(session({ taskId: "", isDraft: undefined })).isDraft).toBe(true);
  });

  it("does not treat a task with no project as a draft", () => {
    expect(normalizeSession(session({ projectId: "", isDraft: undefined })).isDraft).toBe(false);
  });
});

describe("freezeStaleRunning", () => {
  it("leaves a recent running session alone", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const s = session();
    expect(freezeStaleRunning([s])[0]).toBe(s);
    vi.useRealTimers();
  });

  it("pauses a session left running too long and caps only the untrusted stretch", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const startedAt = NOW - 2 * STALE_RUNNING_THRESHOLD_MS;
    const [frozen] = freezeStaleRunning([session({ startedAt, durationSeconds: 600 })]);
    expect(frozen.state).toBe("paused");
    expect(frozen.paused).toBe(true);
    // 10 banked minutes survive; the stretch since the last start is capped.
    expect(frozen.durationSeconds).toBe(600 + STALE_RUNNING_THRESHOLD_MS / 1000);
    vi.useRealTimers();
  });

  it("measures from the last resume, not the first start", () => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    const s = session({ startedAt: NOW - 10 * STALE_RUNNING_THRESHOLD_MS, resumedAt: NOW - 60_000 });
    expect(freezeStaleRunning([s])[0].state).toBe("running");
    vi.useRealTimers();
  });
});

describe("withTaskDisplayFallbacks", () => {
  it("places a legacy instant due date on the local calendar day", () => {
    const instant = new Date(2026, 8, 15, 20, 30).toISOString();
    const [task] = withTaskDisplayFallbacks([
      { id: "t", title: "Due", dateRange: instant, urgency: "normal", status: "todo", createdAt: 1 },
    ]);
    expect(task.dateRange).toBe("2026-09-15");
  });
});

describe("projectWithPatch", () => {
  const base = { id: "p", name: "Acme", clientId: "c1", billedThrough: "2026-01-31", logoPath: "u/f.webp" } as unknown as Project;

  it("clears fields patched to null or empty", () => {
    const next = projectWithPatch(base, { clientId: null, billedThrough: "", logoPath: null } as never);
    expect(next.clientId).toBeUndefined();
    expect(next.billedThrough).toBeUndefined();
    expect(next.logoPath).toBeUndefined();
  });

  it("keeps everything the patch does not touch", () => {
    expect(projectWithPatch(base, { name: "Acme Ltd" })).toMatchObject({ name: "Acme Ltd", clientId: "c1" });
  });
});

describe("mergeSessionLists", () => {
  it("prefers a local edit newer than the server row", () => {
    const remote = session({ durationSeconds: 10, updatedAt: NOW - 1000 });
    const local = session({ durationSeconds: 99, updatedAt: NOW });
    expect(mergeSessionLists([remote], [local])[0].durationSeconds).toBe(99);
  });

  it("lays a queued write over the server row", () => {
    pendingUpdates.set(REMOTE, { durationSeconds: 42 });
    const merged = mergeSessionLists([session({ durationSeconds: 10 })], []);
    pendingUpdates.clear();
    expect(merged[0].durationSeconds).toBe(42);
  });

  it("keeps sessions that exist only on this device", () => {
    const local = session({ id: "k3j4h5g6f7d8s9a0", startedAt: NOW - 5000, durationSeconds: 7 });
    expect(mergeSessionLists([], [local]).map((s) => s.id)).toEqual([local.id]);
  });

  it("drops a local copy of a create that already reached the server", () => {
    const remote = session({ startedAt: NOW - 5000, durationSeconds: 30 });
    const copy = session({ id: "k3j4h5g6f7d8s9a0", startedAt: NOW - 5000, durationSeconds: 30 });
    expect(mergeSessionLists([remote], [copy]).map((s) => s.id)).toEqual([REMOTE]);
  });

  it("leaves out sessions waiting to be deleted", () => {
    pendingDeletes.add("k3j4h5g6f7d8s9a0");
    const local = session({ id: "k3j4h5g6f7d8s9a0" });
    const merged = mergeSessionLists([], [local]);
    pendingDeletes.clear();
    expect(merged).toHaveLength(0);
  });
});

describe("reconcileSessionTasks", () => {
  const LOCAL_TASK = "k3j4h5g6f7d8s9a0";
  const DELETED_TASK = "99999999-8888-7777-6666-555555555555";

  it("invents no task for one the server deleted", () => {
    const tasks = reconcileSessionTasks([], [session({ taskId: DELETED_TASK, state: "confirmed" })]);
    expect(tasks).toHaveLength(0);
  });

  it("keeps a stand-in for a task created offline that has not synced", () => {
    const tasks = reconcileSessionTasks([], [session({ taskId: LOCAL_TASK })]);
    expect(tasks.map((t) => t.id)).toEqual([LOCAL_TASK]);
  });

  it("dates a stand-in on the local calendar day of the session start", () => {
    const startedAt = new Date(2026, 11, 31, 23, 30).getTime();
    const tasks = reconcileSessionTasks([], [session({ taskId: LOCAL_TASK, startedAt })]);
    expect(tasks[0]?.dateRange).toBe("2026-12-31");
  });

  it("makes one stand-in however many sessions point at the task", () => {
    const tasks = reconcileSessionTasks([], [
      session({ id: "a", taskId: LOCAL_TASK }),
      session({ id: "b", taskId: LOCAL_TASK }),
    ]);
    expect(tasks).toHaveLength(1);
  });

  it("honours a pending create for a remote id", () => {
    const tasks = reconcileSessionTasks([], [session({ taskId: DELETED_TASK })], () => true);
    expect(tasks).toHaveLength(1);
  });
});
