import { describe, expect, it, vi } from "vitest";
import type { Project, Session } from "../types";

// session-sync reads pending writes from the sync engine; give it an empty one.
const pendingUpdates = new Map<string, Record<string, unknown>>();
const pendingDeletes = new Map<string, Set<string>>();
const deadLetters: Array<{ entityId: string }> = [];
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
    getPendingUpdates: () => pendingUpdates,
    getPendingDeletes: (entity: string) => deletesFor(entity),
    getDeadLetters: () => deadLetters,
  }),
}));
vi.mock("../supabase", () => ({ api: {} }));

import {
  STALE_RUNNING_THRESHOLD_MS,
  freezeStaleRunning,
  reopenEndedTimers,
  clearRunningFrozenAt,
  repairClassifiedTimers,
  repairCachedSessions,
  ackLocalSessionRepairs,
  reconcileOpenTimers,
  isOpenTimer,
  isClassifiedSession,
  needsDraftClassify,
  isRemoteId,
  reconcileSessionTasks,
  normalizeSession,
  projectWithPatch,
  restoreCompletionAlarm,
  withTaskDisplayFallbacks,
} from "./model";
import {
  dropDeletedElsewhere,
  mergeSessionLists,
  sessionSyncMarks,
  type RemoteSessions,
} from "./session-sync";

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
    expect(normalizeSession(session({ state: undefined, endedAt: NOW, isDraft: true })).state).toBe("draft");
    expect(normalizeSession(session({ state: undefined, paused: true })).state).toBe("paused");
    expect(normalizeSession(session({ state: undefined })).state).toBe("running");
  });

  it("marks an open session without a task as a draft", () => {
    expect(normalizeSession(session({ taskId: "", isDraft: undefined })).isDraft).toBe(true);
  });

  it("does not treat confirmed hours as a draft after the task is gone", () => {
    expect(
      normalizeSession(
        session({ taskId: "", isDraft: undefined, state: "confirmed", endedAt: NOW, paused: true })
      ).isDraft
    ).toBe(false);
  });

  it("does not treat a task with no project as a draft", () => {
    expect(normalizeSession(session({ projectId: "", isDraft: undefined })).isDraft).toBe(false);
  });
});

describe("isOpenTimer", () => {
  it("keeps a live timer open when a leftover end time is still on the row", () => {
    expect(isOpenTimer(session({ state: "running", paused: false, endedAt: NOW }))).toBe(true);
    expect(isOpenTimer(session({ state: "paused", paused: true, endedAt: NOW }))).toBe(true);
    expect(isOpenTimer(session({ state: "confirmed", paused: true, endedAt: NOW }))).toBe(false);
    expect(isOpenTimer(session({ state: undefined, endedAt: NOW, isDraft: true }))).toBe(false);
  });
});

describe("reopenEndedTimers", () => {
  it("clears the end time on a timer that is running again", () => {
    const endedAt = NOW;
    const [reopened] = reopenEndedTimers([
      session({ state: "running", paused: false, endedAt, isDraft: true }),
    ]);
    expect(reopened.endedAt).toBeUndefined();
    expect(reopened.state).toBe("running");
  });

  it("leaves a confirmed session ended", () => {
    const endedAt = NOW;
    const confirmed = session({ state: "confirmed", paused: true, endedAt });
    expect(reopenEndedTimers([confirmed])[0]).toBe(confirmed);
  });
});

describe("repairCachedSessions", () => {
  it("drops a leftover pause stamp on a running timer", () => {
    const [repaired] = repairCachedSessions([
      session({ state: "running", paused: false, frozenAt: NOW - 60_000 }),
    ]);
    expect(repaired.frozenAt).toBeUndefined();
    expect(repaired.state).toBe("running");
  });

  it("keeps a finished draft without a state off confirmed hours", () => {
    const [repaired] = repairCachedSessions([
      session({ state: undefined, endedAt: NOW, isDraft: true, paused: true }),
    ]);
    expect(repaired.state).toBe("draft");
    expect(repaired.isDraft).toBe(true);
  });
});

describe("ackLocalSessionRepairs", () => {
  it("marks a cache pause so a later merge cannot drop it", () => {
    const running = session({ state: "running", paused: false, updatedAt: NOW - 5_000 });
    const paused = session({
      state: "paused",
      paused: true,
      durationSeconds: 40,
      frozenAt: NOW,
      updatedAt: NOW - 5_000,
    });
    const [acked] = ackLocalSessionRepairs([running], [paused], NOW);
    expect(acked).toMatchObject({ state: "paused", unacked: true, updatedAt: NOW });
  });

  it("leaves an unchanged row alone", () => {
    const row = session({ updatedAt: NOW - 5_000 });
    expect(ackLocalSessionRepairs([row], [row], NOW)[0]).toBe(row);
  });

  it("does not mark a missing state as an unacked repair", () => {
    const prior = session({ state: undefined, endedAt: NOW, isDraft: true, paused: true, updatedAt: NOW - 5_000 });
    const [repaired] = repairCachedSessions([prior]);
    const [acked] = ackLocalSessionRepairs([prior], [repaired], NOW);
    expect(acked.state).toBe("draft");
    expect(acked.unacked).toBeUndefined();
  });
});

describe("restoreCompletionAlarm", () => {
  it("puts the estimate prompt back on a paused timer that already rang", () => {
    const paused = session({
      state: "paused",
      paused: true,
      estimateMinutes: 25,
      completionAckMinutes: 25,
    });
    expect(restoreCompletionAlarm([paused], paused.id)).toBe(paused.id);
  });

  it("does not ring after the estimate was extended past the last alarm", () => {
    const paused = session({
      state: "paused",
      paused: true,
      estimateMinutes: 30,
      completionAckMinutes: 25,
    });
    expect(restoreCompletionAlarm([paused], paused.id)).toBeNull();
  });

  it("leaves a running or idle-paused timer quiet", () => {
    const running = session({ state: "running" });
    const idlePaused = session({ state: "paused", paused: true, estimateMinutes: 25 });
    expect(restoreCompletionAlarm([running], running.id)).toBeNull();
    expect(restoreCompletionAlarm([idlePaused], idlePaused.id)).toBeNull();
  });
});

describe("clearRunningFrozenAt", () => {
  it("drops a pause stamp the server left on a running timer", () => {
    const [cleared] = clearRunningFrozenAt([
      session({ state: "running", paused: false, frozenAt: NOW - 60_000 }),
    ]);
    expect(cleared.frozenAt).toBeUndefined();
    expect(cleared.state).toBe("running");
  });

  it("leaves a paused timer frozen", () => {
    const paused = session({ state: "paused", paused: true, frozenAt: NOW });
    expect(clearRunningFrozenAt([paused])[0]).toBe(paused);
  });
});

describe("repairClassifiedTimers", () => {
  it("clears a stale draft flag on a live timer that still has its task", () => {
    const [repaired] = repairClassifiedTimers([
      session({ state: "running", paused: false, taskId: "task-1", isDraft: true }),
    ]);
    expect(repaired.isDraft).toBe(false);
    expect(isClassifiedSession(repaired)).toBe(true);
  });

  it("asks for a task before a finishing draft can be banked", () => {
    expect(
      needsDraftClassify(session({ state: "finishing", paused: true, taskId: "", isDraft: true }))
    ).toBe(true);
    expect(
      needsDraftClassify(session({ state: "finishing", paused: true, taskId: "task-1", isDraft: false }))
    ).toBe(false);
    expect(
      needsDraftClassify(session({ state: "running", paused: false, taskId: "", isDraft: true }))
    ).toBe(false);
  });

  it("leaves an unclassified live draft alone", () => {
    const draft = session({ state: "running", paused: false, taskId: "", isDraft: true });
    expect(repairClassifiedTimers([draft])[0]).toBe(draft);
    expect(isClassifiedSession(draft)).toBe(false);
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
    const next = projectWithPatch(
      { ...base, description: "Keep me" },
      { clientId: null, billedThrough: "", logoPath: null, description: null } as never
    );
    expect(next.clientId).toBeUndefined();
    expect(next.billedThrough).toBeUndefined();
    expect(next.logoPath).toBeUndefined();
    expect(next.description).toBeUndefined();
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

  it("keeps a local pause the server has not stored yet", () => {
    const remote = session({ state: "running", paused: false, updatedAt: NOW - 5_000 });
    const local = session({ state: "paused", paused: true, durationSeconds: 40, updatedAt: NOW });
    expect(mergeSessionLists([remote], [local])[0]).toMatchObject({
      state: "paused",
      paused: true,
      durationSeconds: 40,
    });
  });

  it("lets a resolved idle recovery replace a stale unacked pending gap", () => {
    const remote = session({
      state: "running",
      paused: false,
      updatedAt: NOW + 5_000,
      pendingIdleRecovery: {
        id: "idle-1",
        detectedAt: NOW,
        idleStartedAt: NOW - 60_000,
        idleSeconds: 60,
        status: "trimmed",
      },
    });
    const local = session({
      state: "paused",
      paused: true,
      updatedAt: NOW,
      unacked: true,
      pendingIdleRecovery: {
        id: "idle-1",
        detectedAt: NOW,
        idleStartedAt: NOW - 60_000,
        idleSeconds: 60,
        status: "pending",
      },
    });
    expect(mergeSessionLists([remote], [local])[0].pendingIdleRecovery?.status).toBe("trimmed");
    expect(mergeSessionLists([remote], [local])[0].state).toBe("running");
  });

  it("lets a confirmed server row replace an unacked open timer", () => {
    const remote = session({
      state: "confirmed",
      paused: true,
      endedAt: NOW - 1_000,
      durationSeconds: 60,
      updatedAt: NOW,
    });
    const local = session({
      state: "running",
      paused: false,
      updatedAt: NOW - 5_000,
      unacked: true,
    });
    expect(mergeSessionLists([remote], [local])[0]).toMatchObject({
      state: "confirmed",
      endedAt: NOW - 1_000,
      durationSeconds: 60,
    });
  });

  it("keeps a paused-finish flag the server row does not have yet", () => {
    const remote = session({
      state: "finishing",
      paused: true,
      endedAt: undefined,
      updatedAt: NOW + 5_000,
    });
    const local = session({
      state: "finishing",
      paused: true,
      endedAt: undefined,
      finishFromPaused: true,
      updatedAt: NOW,
    });
    expect(mergeSessionLists([remote], [local])[0].finishFromPaused).toBe(true);
  });

  it("keeps an unacked local pause even when the server stamp is newer", () => {
    const remote = session({ state: "running", paused: false, updatedAt: NOW + 60_000 });
    const local = session({
      state: "paused",
      paused: true,
      durationSeconds: 40,
      updatedAt: NOW,
      unacked: true,
    });
    expect(mergeSessionLists([remote], [local])[0]).toMatchObject({
      state: "paused",
      paused: true,
      durationSeconds: 40,
    });
  });

  it("lays a queued write over the server row", () => {
    pendingUpdates.set(REMOTE, { durationSeconds: 42 });
    const merged = mergeSessionLists([session({ durationSeconds: 10 })], []);
    pendingUpdates.clear();
    expect(merged[0].durationSeconds).toBe(42);
  });

  it("does not let a queued resume reopen confirmed hours", () => {
    const remote = session({
      state: "confirmed",
      paused: true,
      endedAt: NOW - 1_000,
      durationSeconds: 60,
      updatedAt: NOW,
    });
    pendingUpdates.set(REMOTE, {
      state: "running",
      paused: false,
      endedAt: null,
      resumedAt: NOW,
    });
    const merged = mergeSessionLists([remote], [
      session({ state: "running", paused: false, unacked: true }),
    ]);
    pendingUpdates.clear();
    expect(merged[0]).toMatchObject({
      state: "confirmed",
      endedAt: NOW - 1_000,
      durationSeconds: 60,
    });
  });

  it("lets a resolved idle recovery replace a stale queued pending gap", () => {
    const remote = session({
      state: "running",
      paused: false,
      updatedAt: NOW + 5_000,
      pendingIdleRecovery: {
        id: "idle-1",
        detectedAt: NOW,
        idleStartedAt: NOW - 60_000,
        idleSeconds: 60,
        status: "trimmed",
      },
    });
    pendingUpdates.set(REMOTE, {
      state: "paused",
      paused: true,
      pendingIdleRecovery: {
        id: "idle-1",
        detectedAt: NOW,
        idleStartedAt: NOW - 60_000,
        idleSeconds: 60,
        status: "pending",
      },
    });
    const merged = mergeSessionLists([remote], [
      session({
        state: "paused",
        paused: true,
        pendingIdleRecovery: {
          id: "idle-1",
          detectedAt: NOW,
          idleStartedAt: NOW - 60_000,
          idleSeconds: 60,
          status: "pending",
        },
      }),
    ]);
    pendingUpdates.clear();
    expect(merged[0].pendingIdleRecovery?.status).toBe("trimmed");
    expect(merged[0].state).toBe("running");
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

  it("keeps a local copy that still has a note the server row does not", () => {
    const remote = session({ startedAt: NOW - 5000, durationSeconds: 30, notes: [] });
    const copy = session({
      id: "k3j4h5g6f7d8s9a0",
      startedAt: NOW - 5000,
      durationSeconds: 30,
      notes: [{ id: "n1", timestamp: 12, text: "called the client" }],
      unacked: true,
    });
    expect(mergeSessionLists([remote], [copy]).map((s) => s.id).sort()).toEqual(
      [REMOTE, copy.id].sort()
    );
  });

  it("keeps a local copy whose duration does not match the server row", () => {
    const remote = session({ startedAt: NOW - 5000, durationSeconds: 30 });
    const copy = session({ id: "k3j4h5g6f7d8s9a0", startedAt: NOW - 5000, durationSeconds: 45 });
    expect(mergeSessionLists([remote], [copy]).map((s) => s.id).sort()).toEqual(
      [REMOTE, copy.id].sort()
    );
  });

  it("leaves out sessions waiting to be deleted", () => {
    deletesFor("sessions").add("k3j4h5g6f7d8s9a0");
    const local = session({ id: "k3j4h5g6f7d8s9a0" });
    const merged = mergeSessionLists([], [local]);
    pendingDeletes.clear();
    expect(merged).toHaveLength(0);
  });

  it("unlinks logged time while a project delete is still queued", () => {
    deletesFor("projects").add("p");
    const remote = session({ projectId: "p", taskId: "t", billedThrough: undefined });
    const local = session({ projectId: "", taskId: "", billedThrough: "2026-09-15" });
    const merged = mergeSessionLists([remote], [local]);
    pendingDeletes.clear();
    expect(merged[0]).toEqual(
      expect.objectContaining({ projectId: "", taskId: "", billedThrough: "2026-09-15", isDraft: false })
    );
  });

  it("keeps a local idle return the server row has not stored yet", () => {
    const remote = session({
      state: "paused",
      paused: true,
      pendingIdleRecovery: {
        id: "idle-1",
        detectedAt: NOW,
        idleStartedAt: NOW - 60_000,
        idleSeconds: 60,
        status: "pending",
      },
    });
    const local = session({
      state: "paused",
      paused: true,
      pendingIdleRecovery: { ...remote.pendingIdleRecovery!, returnedAt: NOW },
    });
    expect(mergeSessionLists([remote], [local])[0].pendingIdleRecovery?.returnedAt).toBe(NOW);
  });
});

describe("dropDeletedElsewhere", () => {
  const OTHER = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

  function remoteRead(sessions: Session[], complete: boolean): RemoteSessions {
    return { sessions, complete, startedAt: NOW };
  }

  it("keeps a missing remote row when the read was only a delta", () => {
    const kept = session({ id: OTHER, updatedAt: NOW - 120_000 });
    expect(dropDeletedElsewhere([kept], remoteRead([], false), null).map((s) => s.id)).toEqual([OTHER]);
  });

  it("drops a remote row the complete read no longer has", () => {
    const gone = session({ id: OTHER, updatedAt: NOW - 120_000 });
    expect(dropDeletedElsewhere([gone], remoteRead([], true), null)).toEqual([]);
  });

  it("still drops a deleted row when the complete read is large", () => {
    const gone = session({ id: OTHER, updatedAt: NOW - 120_000 });
    const kept = session({ id: REMOTE, updatedAt: NOW - 120_000 });
    expect(dropDeletedElsewhere([gone, kept], remoteRead([kept], true), null).map((s) => s.id)).toEqual([
      REMOTE,
    ]);
  });

  it("keeps local rows, queued writes, parked writes, and recent writes", () => {
    const local = session({ id: "k3j4h5g6f7d8s9a0", updatedAt: NOW - 120_000 });
    const queued = session({ id: OTHER, updatedAt: NOW - 120_000 });
    const parkedId = "bbbbbbbb-cccc-dddd-eeee-ffffffffffff";
    const parked = session({ id: parkedId, updatedAt: NOW - 120_000 });
    const active = session({ id: REMOTE, updatedAt: NOW - 120_000 });
    const recent = session({
      id: "cccccccc-dddd-eeee-ffff-000000000000",
      updatedAt: NOW - 10_000,
    });
    pendingUpdates.set(OTHER, { notes: [] });
    deadLetters.push({ entityId: parkedId });
    const kept = dropDeletedElsewhere(
      [local, queued, parked, active, recent],
      remoteRead([], true),
      REMOTE
    ).map((s) => s.id);
    pendingUpdates.delete(OTHER);
    deadLetters.length = 0;
    expect(kept.sort()).toEqual([local.id, OTHER, parkedId, recent.id].sort());
  });

  it("drops an old open timer the complete read no longer has", () => {
    const active = session({ id: REMOTE, updatedAt: NOW - 120_000, state: "running", paused: false });
    expect(dropDeletedElsewhere([active], remoteRead([], true), REMOTE)).toEqual([]);
  });
});

describe("sessionSyncMarks", () => {
  it("advances the cursor and records a complete read", () => {
    const marks = sessionSyncMarks({
      sessions: [session({ updatedAt: NOW - 5_000 }), session({ id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", updatedAt: NOW })],
      complete: true,
      startedAt: NOW,
    });
    expect(marks).toEqual({ sessionsCursor: NOW, sessionsFullSyncAt: NOW });
  });

  it("does not stamp a full sync after a delta read", () => {
    const marks = sessionSyncMarks({
      sessions: [session({ updatedAt: NOW })],
      complete: false,
      startedAt: NOW,
    });
    expect(marks).toEqual({ sessionsCursor: NOW });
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

describe("reconcileOpenTimers", () => {
  it("keeps the preferred open timer and pauses the other running one", () => {
    const older = session({ id: "older", startedAt: NOW - 60_000, state: "running", paused: false });
    const newer = session({ id: "newer", startedAt: NOW, state: "running", paused: false });
    const result = reconcileOpenTimers([older, newer], "older", NOW);
    expect(result.activeSessionId).toBe("older");
    expect(result.sessions.find((row) => row.id === "newer")).toMatchObject({
      state: "paused",
      paused: true,
      frozenAt: NOW,
    });
    expect(isOpenTimer(result.sessions.find((row) => row.id === "older")!)).toBe(true);
  });

  it("picks the newest start when this device has no preferred timer", () => {
    const older = session({ id: "older", startedAt: NOW - 60_000, state: "paused", paused: true });
    const newer = session({ id: "newer", startedAt: NOW, state: "running", paused: false });
    expect(reconcileOpenTimers([older, newer], null, NOW).activeSessionId).toBe("newer");
  });
});
