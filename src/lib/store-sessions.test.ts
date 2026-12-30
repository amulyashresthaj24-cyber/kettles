/**
 * Session lifecycle tests for the Zustand store.
 *
 * The store is where the timer's money math actually lives, and it had no test
 * coverage — a resume path that double-counted paused time shipped undetected.
 * The edge API, connectivity, and the sync queue are stubbed so the lifecycle
 * can be driven without a browser, a Tauri host, or a network.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { TIMELINE_VERSION, elapsedSecondsFor } from "./session-timeline";
import { clearSessionNoteDraft, readSessionNoteDraft, writeSessionNoteDraft } from "./session-note-draft";
import { uid } from "./format";
import type { Session } from "./types";

// ─── Stubs ───────────────────────────────────────────────────────────────────

let online = true;

// zustand's persist middleware wants a Storage. An in-memory one keeps the
// middleware quiet and exercises the same write path. Hoisted, because the
// store grabs `localStorage` when it is imported: stubbed any later, Node 22+
// hands it its own global, which is `undefined` without --localstorage-file.
vi.hoisted(() => {
  const memStore = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => memStore.get(k) ?? null,
    setItem: (k: string, v: string) => void memStore.set(k, v),
    removeItem: (k: string) => void memStore.delete(k),
    clear: () => memStore.clear(),
    key: (i: number) => Array.from(memStore.keys())[i] ?? null,
    get length() {
      return memStore.size;
    },
  });
});

vi.mock("./desktop", () => ({
  isOnline: () => online,
  onConnectionChange: () => () => {},
  isDesktop: () => false,
  invoke: async () => undefined,
  listen: async () => () => {},
  notify: async () => undefined,
  setTrayTitle: async () => undefined,
}));

type Queued = { entity: string; action: string; entityId: string; payload: Record<string, unknown> };
const queued: Queued[] = [];

vi.mock("./sync-engine", () => ({
  getSyncEngine: () => ({
    enqueue: (op: Queued) => queued.push(op),
    beginDirectWrite: (entity: string, action: string, entityId: string, payload: Record<string, unknown>) => {
      queued.push({ entity, action, entityId, payload });
    },
    finishDirectWrite: (outcome: "sent" | "unreachable" | "refused") => {
      if (outcome === "unreachable") return;
      const index = [...queued].reverse().findIndex((op) => op.action === "update" || op.action === "delete");
      if (index === -1) return;
      queued.splice(queued.length - 1 - index, 1);
    },
    hasPendingCreate: (entity: string, entityId: string) =>
      queued.some((q) => q.entity === entity && q.entityId === entityId && q.action === "create"),
    hasPending: (entity: string, entityId: string) =>
      queued.some((q) => q.entity === entity && q.entityId === entityId),
    resolveId: (entity: string, entityId: string) => remapped.get(`${entity}:${entityId}`) ?? entityId,
    getDeadLetters: () => deadLetters,
    getPendingCount: () => queued.length,
    getPendingUpdates: (entity: string) => {
      const map = new Map<string, Record<string, unknown>>();
      for (const op of queued) {
        if (op.entity !== entity || (op.action !== "create" && op.action !== "update")) continue;
        const previous = map.get(op.entityId);
        map.set(op.entityId, previous ? { ...previous, ...op.payload } : { ...op.payload });
      }
      return map;
    },
    getPendingCreates: () => new Map(),
    getPendingDeletes: (entity: string) =>
      new Set(queued.filter((q) => q.entity === entity && q.action === "delete").map((q) => q.entityId)),
    getStatus: () => ({ pending: 0, deadLetters: 0, syncing: false }),
    subscribe: () => () => {},
    subscribeIdRemaps: () => () => {},
    subscribeSyncSuccess: () => () => {},
    flush: async () => {},
  }),
}));

/**
 * Fake edge API. `create` mints a 36-char id like Postgres does, so the store's
 * remote-vs-local id check sees what it would see in production.
 */
const REMOTE_ID = "11111111-2222-3333-4444-555555555555";
let apiCalls: Array<{ method: string; id?: string; payload?: unknown }> = [];
/** What `api.sessions.list` returns. */
let remoteSessions: Session[] = [];
/** Session writes fail the way `edgeFunction` does when the server can't be reached. */
let apiNetworkDown = false;
/** False to play a server deployed before incremental session reads. */
let serverSupportsDelta = true;
/** Session updates are refused by the server (a 4xx, not an outage). */
let apiRefusesUpdates = false;
/** Only session updates are refused, so a project delete can still land. */
let apiRefusesSessionUpdates = false;
/** Session creates are refused by the server (a 4xx, not an outage). */
let apiRefusesSessionCreates = false;
/** Session deletes are refused by the server (a 4xx, not an outage). */
let apiRefusesDeletes = false;
/** The open-timer list fails, so review cannot see another device's clock. */
let apiListFails = false;
/** Refuse only the draft classify update, so a following confirm can still land. */
let apiRefusesClassify = false;
let apiRefusesShareList = false;
/** Refuse the Nth session update (1-based). 0 disables the refusal. */
let refuseSessionUpdateOnCall = 0;
let sessionUpdateCalls = 0;
let remoteTasks: Array<Record<string, unknown>> = [];
let remoteProjects: Array<Record<string, unknown>> = [];
let remoteClients: Array<Record<string, unknown>> = [];
/**
 * When set, every session create/update/delete waits on this before answering,
 * so a test can act while a request is still on the wire.
 */
let holdSessionWrites: Promise<void> | null = null;
let holdSessionReads: Promise<void> | null = null;
let holdTaskWrites: Promise<void> | null = null;
/** Server ids the sync engine has already minted for local rows. */
const remapped = new Map<string, string>();
const deadLetters: Array<{ entityId: string }> = [];

function holdReads() {
  let release!: () => void;
  holdSessionReads = new Promise<void>((resolve) => {
    release = resolve;
  });
  return () => {
    holdSessionReads = null;
    release();
  };
}

function holdWrites() {
  let release!: () => void;
  holdSessionWrites = new Promise<void>((resolve) => {
    release = resolve;
  });
  return () => {
    holdSessionWrites = null;
    release();
  };
}

function networkError() {
  const error = new Error("Can't reach the server");
  error.name = "NetworkError";
  return error;
}

vi.mock("./supabase", () => ({
  GoogleCalendarReconnectError: class extends Error {},
  isNetworkError: (error: unknown) => error instanceof Error && error.name === "NetworkError",
  getAppOrigin: () => "http://localhost:3000",
  api: {
    sessions: {
      create: async (payload: Record<string, unknown>) => {
        apiCalls.push({ method: "create", payload });
        if (holdSessionWrites) await holdSessionWrites;
        if (apiRefusesSessionCreates) throw new Error("400: refused");
        return { ...payload, id: REMOTE_ID };
      },
      update: async (id: string, payload: Record<string, unknown>) => {
        apiCalls.push({ method: "update", id, payload });
        if (holdSessionWrites) await holdSessionWrites;
        if (apiNetworkDown) throw networkError();
        if (apiRefusesUpdates || apiRefusesSessionUpdates) throw new Error("400: refused");
        sessionUpdateCalls += 1;
        if (refuseSessionUpdateOnCall > 0 && sessionUpdateCalls === refuseSessionUpdateOnCall) {
          throw new Error("400: refused");
        }
        if (apiRefusesClassify && payload.state == null && "billable" in payload) {
          throw new Error("400: refused");
        }
        return { id, ...payload };
      },
      delete: async (id: string) => {
        apiCalls.push({ method: "delete", id });
        if (holdSessionWrites) await holdSessionWrites;
        if (apiRefusesDeletes) throw new Error("400: refused");
        return { success: true };
      },
      list: async (filters?: { updatedSince?: number }) => {
        apiCalls.push({ method: "list", payload: filters });
        if (apiListFails) throw new Error("Can't list sessions");
        const snapshot = remoteSessions;
        if (holdSessionReads) await holdSessionReads;
        if (filters?.updatedSince === undefined) return { sessions: snapshot };
        if (!serverSupportsDelta) return { sessions: snapshot };
        const since = filters.updatedSince;
        return {
          sessions: snapshot.filter((s) => (s.updatedAt ?? 0) >= since),
          total: snapshot.length,
          ids: snapshot.map((s) => s.id),
        };
      },
    },
    tasks: {
      list: async () => ({ tasks: remoteTasks }),
      create: async (payload: Record<string, unknown>) => {
        apiCalls.push({ method: "tasks.create", payload });
        return { ...payload, id: REMOTE_ID };
      },
      update: async (id: string, payload: Record<string, unknown>) => {
        apiCalls.push({ method: "tasks.update", id, payload });
        if (holdTaskWrites) await holdTaskWrites;
        if (apiRefusesUpdates) throw new Error("400: refused");
        return { id, ...payload };
      },
      delete: async (id: string) => {
        apiCalls.push({ method: "tasks.delete", id });
        return { success: true };
      },
    },
    projects: {
      list: async () => ({ projects: remoteProjects }),
      create: async () => ({}),
      update: async (id: string, payload: Record<string, unknown>) => {
        apiCalls.push({ method: "projects.update", id, payload });
        return { id, ...payload };
      },
      delete: async (id: string) => {
        apiCalls.push({ method: "projects.delete", id });
        if (apiRefusesUpdates) throw new Error("400: refused");
        return { success: true };
      },
    },
    clients: {
      list: async () => ({ clients: remoteClients }),
      create: async () => ({}),
      update: async (id: string, payload: Record<string, unknown>) => {
        apiCalls.push({ method: "clients.update", id, payload });
        if (apiRefusesUpdates) throw new Error("400: refused");
        return { id, ...payload };
      },
      delete: async () => ({}),
    },
    profile: { get: async () => null, upsert: async () => ({}) },
    reportShares: {
      list: async () => {
        apiCalls.push({ method: "reportShares.list" });
        if (apiRefusesShareList) throw new Error("503: shares unavailable");
        return { shares: [] };
      },
      rotateToken: async (id: string) => {
        apiCalls.push({ method: "reportShares.rotateToken", id });
        return {
          id,
          token: "rotated-token",
          url: "https://www.kettles.works/share?t=rotated-token",
          tokenPrefix: "rotated-",
          name: "Client report",
          filters: { projectId: null, clientId: null, tag: null, billable: "all" },
          options: {
            showEarnings: true,
            showTaskTitles: true,
            showNotes: true,
            allowExport: true,
            defaultPeriodMode: "month",
          },
          timezone: "UTC",
          passwordProtected: false,
          expiresAt: null,
          revokedAt: null,
          viewCount: 0,
          lastViewedAt: null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          schemaVersion: 1,
        };
      },
      create: async (payload: Record<string, unknown>) => {
        apiCalls.push({ method: "reportShares.create", payload });
        return {
          id: "share-1",
          token: "share-token",
          url: "https://www.kettles.works/share?t=share-token",
          tokenPrefix: "share-to",
          name: payload.name,
          filters: payload.filters,
          options: payload.options,
          timezone: payload.timezone,
          passwordProtected: false,
          expiresAt: null,
          revokedAt: null,
          viewCount: 0,
          lastViewedAt: null,
          createdAt: Date.now(),
          updatedAt: Date.now(),
          schemaVersion: 1,
        };
      },
    },
  },
}));

// vi.mock calls above are hoisted, so a plain import still gets the stubs.
import {
  DEFAULT_PREFERENCES,
  remapStoreIds,
  repairStaleResumedAt,
  settleWrites,
  useApp,
} from "./store-supabase";

// ─── Fixtures ────────────────────────────────────────────────────────────────

const TASK_ID = "task-1";
const PROJECT_ID = "project-1";
const MIN = 60_000;

function seedTask() {
  useApp.setState({
    tasks: [
      {
        id: TASK_ID,
        title: "Write the report",
        projectId: PROJECT_ID,
        status: "doing",
        tags: [],
        createdAt: Date.now(),
      } as never,
    ],
    projects: [{ id: PROJECT_ID, name: "Acme", billable: true } as never],
  });
}

function active(): Session {
  const { sessions, activeSessionId } = useApp.getState();
  const s = sessions.find((x) => x.id === activeSessionId);
  if (!s) throw new Error("no active session");
  return s;
}

beforeEach(() => {
  online = true;
  queued.length = 0;
  deadLetters.length = 0;
  apiCalls = [];
  remoteSessions = [];
  apiNetworkDown = false;
  apiRefusesUpdates = false;
  apiRefusesSessionUpdates = false;
  apiRefusesSessionCreates = false;
  apiRefusesDeletes = false;
  apiListFails = false;
  apiRefusesClassify = false;
  apiRefusesShareList = false;
  refuseSessionUpdateOnCall = 0;
  sessionUpdateCalls = 0;
  remoteTasks = [];
  remoteProjects = [];
  remoteClients = [];
  holdSessionWrites = null;
  holdSessionReads = null;
  holdTaskWrites = null;
  remapped.clear();
  serverSupportsDelta = true;
  useApp.setState({ sessionsCursor: undefined, sessionsFullSyncAt: undefined });
  vi.useRealTimers();
  useApp.setState({
    sessions: [],
    activeSessionId: null,
    pendingIdleRecoverySessionId: null,
    tasks: [],
    projects: [],
    error: null,
  });
  seedTask();
  clearSessionNoteDraft();
});

// ─── Timeline ────────────────────────────────────────────────────────────────

describe("session timeline", () => {
  it("stamps the current timeline version on new sessions", async () => {
    await useApp.getState().startSession(TASK_ID);
    expect(active().timelineVersion).toBe(TIMELINE_VERSION);
  });

  it("stamps the current timeline version on draft sessions", async () => {
    const draft = await useApp.getState().startDraftSession(PROJECT_ID);
    expect(draft?.timelineVersion).toBe(TIMELINE_VERSION);
  });

  it("does not re-count paused time across a pause/resume cycle", async () => {
    // Regression: resume used to leave a stale `resumedAt` behind, so elapsed
    // was measured from an *earlier* resume and the whole break got billed.
    vi.useFakeTimers();
    const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);
    vi.setSystemTime(t0);

    await useApp.getState().startSession(TASK_ID);

    vi.setSystemTime(t0 + 10 * MIN);
    await useApp.getState().pauseSession();
    expect(active().durationSeconds).toBe(600);

    // 20 minute break, then back to work.
    vi.setSystemTime(t0 + 30 * MIN);
    await useApp.getState().resumeSession();

    vi.setSystemTime(t0 + 31 * MIN);
    expect(elapsedSecondsFor(active())).toBe(660); // 10 worked + 1 worked, break excluded
  });

  it("does not re-count time on a session that already carries resumedAt", async () => {
    // The real-world trigger. Idle recovery stamps `resumedAt`; every later
    // pause/resume then measured elapsed from that *old* stamp, adding the
    // whole intervening stretch — including the break — a second time.
    vi.useFakeTimers();
    const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);
    vi.setSystemTime(t0);
    await useApp.getState().startSession(TASK_ID);

    // Idle recovery resumed the session at t0 with 10 minutes already banked.
    useApp.setState({
      sessions: useApp.getState().sessions.map((s) => ({
        ...s,
        startedAt: t0 - 30 * MIN,
        resumedAt: t0,
        durationSeconds: 600,
        state: "running" as const,
        paused: false,
      })),
    });

    vi.setSystemTime(t0 + 10 * MIN);
    await useApp.getState().pauseSession();
    expect(active().durationSeconds).toBe(1200);

    vi.setSystemTime(t0 + 30 * MIN); // 20 minute break
    await useApp.getState().resumeSession();

    vi.setSystemTime(t0 + 30 * MIN + 1000);
    expect(elapsedSecondsFor(active())).toBe(1201);
  });

  it("remembers a paused finish so Back can pause again after a reload", async () => {
    await useApp.getState().startSession(TASK_ID);
    await useApp.getState().pauseSession();
    await useApp.getState().finishSession();
    expect(active().state).toBe("finishing");
    expect(active().finishFromPaused).toBe(true);

    await useApp.getState().resumeFromFinishing();
    expect(active().state).toBe("running");
    expect(active().finishFromPaused).toBeUndefined();
  });

  it("keeps startedAt immutable across a resume", async () => {
    vi.useFakeTimers();
    const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);
    vi.setSystemTime(t0);

    await useApp.getState().startSession(TASK_ID);
    const startedAt = active().startedAt;

    vi.setSystemTime(t0 + 10 * MIN);
    await useApp.getState().pauseSession();
    vi.setSystemTime(t0 + 30 * MIN);
    await useApp.getState().resumeSession();

    expect(active().startedAt).toBe(startedAt);
    expect(active().resumedAt).toBe(t0 + 30 * MIN);
    expect(active().frozenAt).toBeUndefined();
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        payload: expect.objectContaining({ state: "running", frozenAt: null }),
      })
    );
  });

  it("survives repeated pause/resume cycles without inflating", async () => {
    vi.useFakeTimers();
    const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);
    vi.setSystemTime(t0);
    await useApp.getState().startSession(TASK_ID);

    let clock = t0;
    for (let i = 0; i < 3; i++) {
      clock += 5 * MIN;
      vi.setSystemTime(clock);
      await useApp.getState().pauseSession();
      clock += 15 * MIN; // long break each time
      vi.setSystemTime(clock);
      await useApp.getState().resumeSession();
    }
    vi.setSystemTime(clock);
    expect(elapsedSecondsFor(active())).toBe(3 * 5 * 60);
  });
});

// ─── Offline ─────────────────────────────────────────────────────────────────

describe("offline session lifecycle", () => {
  it("does not start a second timer when the server already has one open", async () => {
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: TASK_ID,
        projectId: PROJECT_ID,
        billable: false,
        startedAt: Date.now() - 30_000,
        durationSeconds: 30,
        paused: false,
        state: "running",
        notes: [],
      },
    ];

    await expect(useApp.getState().startSession(TASK_ID)).resolves.toBeNull();
    expect(useApp.getState().activeSessionId).toBe(REMOTE_ID);
    expect(useApp.getState().sessions.filter((session) => session.state === "running")).toHaveLength(1);
    expect(apiCalls.some((call) => call.method === "create")).toBe(false);
  });

  it("does not start a draft timer when the server already has one open", async () => {
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: TASK_ID,
        projectId: PROJECT_ID,
        billable: false,
        startedAt: Date.now() - 30_000,
        durationSeconds: 30,
        paused: false,
        state: "running",
        notes: [],
      },
    ];

    await expect(useApp.getState().startDraftSession(PROJECT_ID)).resolves.toBeNull();
    expect(useApp.getState().activeSessionId).toBe(REMOTE_ID);
    expect(useApp.getState().sessions.filter((session) => session.state === "running")).toHaveLength(1);
    expect(apiCalls.some((call) => call.method === "create")).toBe(false);
  });

  it("does not start a timer on an archived project", async () => {
    useApp.setState({
      projects: [{ id: PROJECT_ID, name: "Acme", billable: true, archived: true, status: "archived" } as never],
      error: null,
    });

    await expect(useApp.getState().startSession(TASK_ID)).resolves.toBeNull();
    await expect(useApp.getState().startDraftSession(PROJECT_ID)).resolves.toBeNull();
    expect(useApp.getState().sessions).toHaveLength(0);
    expect(useApp.getState().activeSessionId).toBeNull();
    expect(useApp.getState().error).toContain("archived");
    expect(apiCalls.some((call) => call.method === "create")).toBe(false);
  });

  it("still classifies a draft that was already on a project later archived", async () => {
    const draft: Session = {
      id: REMOTE_ID,
      taskId: "",
      projectId: PROJECT_ID,
      billable: false,
      startedAt: Date.now() - 60_000,
      durationSeconds: 60,
      paused: true,
      state: "finishing",
      isDraft: true,
      notes: [],
    };
    useApp.setState({
      sessions: [draft],
      activeSessionId: draft.id,
      projects: [{ id: PROJECT_ID, name: "Acme", billable: true, archived: true, status: "archived" } as never],
    });

    expect(await useApp.getState().classifyDraftSession(TASK_ID, PROJECT_ID, false)).toBe(true);
    expect(useApp.getState().sessions[0]?.taskId).toBe(TASK_ID);
    expect(useApp.getState().sessions[0]?.isDraft).toBe(false);
  });

  it("refuses a second timer when another open session is already in the ledger", async () => {
    useApp.setState({
      sessions: [
        {
          id: REMOTE_ID,
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: false,
          startedAt: Date.now() - 30_000,
          durationSeconds: 30,
          paused: true,
          state: "paused",
          notes: [],
        },
      ],
      activeSessionId: null,
    });

    await expect(useApp.getState().startSession(TASK_ID)).resolves.toBeNull();
    expect(useApp.getState().sessions).toHaveLength(1);
  });

  it("starts a running timer while offline and queues the create", async () => {
    online = false;
    const session = await useApp.getState().startSession(TASK_ID);

    expect(session).not.toBeNull();
    expect(active().state).toBe("running");
    expect(apiCalls).toHaveLength(0);
    expect(queued).toContainEqual(
      expect.objectContaining({ entity: "sessions", action: "create" })
    );
  });

  it("commits a pause locally while offline instead of throwing it away", async () => {
    await useApp.getState().startSession(TASK_ID);
    online = false;
    apiCalls = [];

    await useApp.getState().pauseSession();

    expect(active().state).toBe("paused");
    expect(useApp.getState().error).toBeNull();
    expect(apiCalls).toHaveLength(0);
    expect(queued.some((q) => q.action === "update" && "state" in q.payload)).toBe(true);
  });

  it("closes the session on stop while offline", async () => {
    await useApp.getState().startSession(TASK_ID);
    online = false;

    await useApp.getState().stopSession();

    const stopped = useApp.getState().sessions[0];
    expect(useApp.getState().activeSessionId).toBeNull();
    expect(stopped.state).toBe("confirmed");
    expect(stopped.endedAt).toBeGreaterThan(0);
  });
});

// ─── Timers started offline ──────────────────────────────────────────────────
//
// These rows have a local id and a create on the queue. Every later write has
// to reach that create, or it replays the "running" snapshot on reconnect and
// the timer comes back.

describe("timer started offline", () => {
  async function startOffline(): Promise<string> {
    online = false;
    const session = await useApp.getState().startSession(TASK_ID);
    if (!session) throw new Error("did not start");
    return session.id;
  }

  const writesFor = (id: string) => queued.filter((q) => q.entity === "sessions" && q.entityId === id);

  it("sends a pause to the queued create", async () => {
    const id = await startOffline();
    await useApp.getState().pauseSession();

    expect(writesFor(id)).toContainEqual(
      expect.objectContaining({ action: "update", payload: expect.objectContaining({ state: "paused" }) })
    );
  });

  it("sends a stop to the queued create", async () => {
    const id = await startOffline();
    await useApp.getState().stopSession();

    const last = writesFor(id).at(-1);
    expect(last?.action).toBe("create");
    expect(last?.payload).toEqual(expect.objectContaining({ state: "confirmed" }));
  });

  it("cancels the queued create when the timer is discarded", async () => {
    const id = await startOffline();
    await useApp.getState().discardSession();

    expect(writesFor(id).at(-1)?.action).toBe("delete");
    expect(useApp.getState().sessions).toHaveLength(0);
  });

  it("does not create the row a second time when confirmed back online", async () => {
    const id = await startOffline();
    online = true;
    await useApp.getState().finishSession();
    await useApp.getState().confirmSession();

    expect(apiCalls.filter((c) => c.method === "create")).toHaveLength(0);
    const last = writesFor(id).at(-1);
    expect(last?.action).toBe("create");
    expect(last?.payload).toEqual(expect.objectContaining({ state: "confirmed" }));
  });

  it("creates a draft timer on the server so another device can see it", async () => {
    await useApp.getState().startDraftSession(PROJECT_ID);
    await settleWrites("sessions");

    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "create",
        payload: expect.objectContaining({ isDraft: true, state: "running", taskId: "" }),
      })
    );
    expect(useApp.getState().sessions[0]?.id).toBe(REMOTE_ID);

    await useApp.getState().pauseSession();
    await useApp.getState().discardSession();
    expect(apiCalls.some((call) => call.method === "delete")).toBe(true);
  });
});

// ─── Id remaps ───────────────────────────────────────────────────────────────

describe("remapStoreIds", () => {
  const LOCAL = "local-id-1234567";
  const REMOTE = "99999999-8888-7777-6666-555555555555";

  function slice() {
    const { clients, projects, tasks, sessions, activeSessionId, pendingIdleRecoverySessionId,
      completionAlarmSessionId, selectedProjectId, selectedTaskId, characterAwardedKeys, characterLedger } = useApp.getState();
    return { clients, projects, tasks, sessions, activeSessionId, pendingIdleRecoverySessionId,
      completionAlarmSessionId, selectedProjectId, selectedTaskId, characterAwardedKeys, characterLedger };
  }

  const session = (id: string, extra: Partial<Session> = {}): Session =>
    ({ id, taskId: TASK_ID, projectId: PROJECT_ID, startedAt: 1, durationSeconds: 60, state: "confirmed",
      paused: true, endedAt: 60_001, billable: true, notes: [], ...extra }) as Session;

  it("renames a session and the active pointer", () => {
    useApp.setState({ sessions: [session(LOCAL, { state: "running", endedAt: undefined })], activeSessionId: LOCAL });
    const next = remapStoreIds(slice(), { entity: "sessions", localId: LOCAL, remoteId: REMOTE });

    expect(next.sessions?.map((s) => s.id)).toEqual([REMOTE]);
    expect(next.activeSessionId).toBe(REMOTE);
  });

  it("keeps one row when the server copy is already loaded", () => {
    // The double-billing case: both copies used to survive.
    useApp.setState({ sessions: [session(LOCAL, { durationSeconds: 90 }), session(REMOTE)] });
    const next = remapStoreIds(slice(), { entity: "sessions", localId: LOCAL, remoteId: REMOTE });

    expect(next.sessions).toHaveLength(1);
    expect(next.sessions?.[0]).toEqual(expect.objectContaining({ id: REMOTE, durationSeconds: 90 }));
  });

  it("points sessions at a remapped task", () => {
    useApp.setState({
      tasks: [{ id: LOCAL, title: "Offline task", projectId: PROJECT_ID, status: "todo" } as never],
      sessions: [session(REMOTE, { taskId: LOCAL })],
      selectedTaskId: LOCAL,
    });
    const next = remapStoreIds(slice(), { entity: "tasks", localId: LOCAL, remoteId: REMOTE });

    expect(next.tasks?.[0].id).toBe(REMOTE);
    expect(next.sessions?.[0].taskId).toBe(REMOTE);
    expect(next.selectedTaskId).toBe(REMOTE);
  });

  it("rewrites a Game Mode award key when a task id is remapped", () => {
    useApp.setState({
      tasks: [{ id: LOCAL, title: "Offline task", projectId: PROJECT_ID, status: "done" } as never],
      characterAwardedKeys: [`task:${LOCAL}`],
    });
    const next = remapStoreIds(slice(), { entity: "tasks", localId: LOCAL, remoteId: REMOTE });
    expect(next.characterAwardedKeys).toEqual([`task:${REMOTE}`]);
  });

  it("rewrites a Game Mode ledger row when a task id is remapped", () => {
    useApp.setState({
      tasks: [{ id: LOCAL, title: "Offline task", projectId: PROJECT_ID, status: "done" } as never],
      characterAwardedKeys: [`task:${LOCAL}`],
      characterLedger: [
        {
          id: "local_award",
          idempotencyKey: `task:${LOCAL}`,
          eventType: "task_complete",
          sourceId: LOCAL,
          xpDelta: 40,
          goldDelta: 22,
          createdAt: 1,
        },
      ],
    });
    const next = remapStoreIds(slice(), { entity: "tasks", localId: LOCAL, remoteId: REMOTE });
    expect(next.characterLedger).toEqual([
      expect.objectContaining({ idempotencyKey: `task:${REMOTE}`, sourceId: REMOTE }),
    ]);
  });

  it("points tasks and sessions at a remapped project", () => {
    useApp.setState({
      projects: [{ id: LOCAL, name: "Offline project" } as never],
      tasks: [{ id: TASK_ID, title: "T", projectId: LOCAL, status: "todo" } as never],
      sessions: [session(REMOTE, { projectId: LOCAL })],
    });
    const next = remapStoreIds(slice(), { entity: "projects", localId: LOCAL, remoteId: REMOTE });

    expect(next.projects?.[0].id).toBe(REMOTE);
    expect(next.tasks?.[0].projectId).toBe(REMOTE);
    expect(next.sessions?.[0].projectId).toBe(REMOTE);
  });

  it("points projects at a remapped client", () => {
    useApp.setState({
      clients: [{ id: LOCAL, name: "Offline client" } as never],
      projects: [{ id: PROJECT_ID, name: "Acme", clientId: LOCAL } as never],
    });
    const next = remapStoreIds(slice(), { entity: "clients", localId: LOCAL, remoteId: REMOTE });

    expect(next.clients?.[0].id).toBe(REMOTE);
    expect(next.projects?.[0].clientId).toBe(REMOTE);
  });
});

// ─── Leftover duplicates ─────────────────────────────────────────────────────

describe("loadSessions duplicate repair", () => {
  const base: Partial<Session> = { taskId: TASK_ID, projectId: PROJECT_ID, state: "confirmed",
    paused: true, billable: true, notes: [] };

  it("drops a local copy of a session the server already has", async () => {
    // Left behind by a replayed offline create before remaps were applied.
    const startedAt = Date.UTC(2026, 10, 2, 9, 0, 0, 123);
    useApp.setState({
      sessions: [{ ...base, id: uid(), startedAt, endedAt: startedAt + 3_600_000, durationSeconds: 3600 } as Session],
    });
    remoteSessions = [{ ...base, id: REMOTE_ID, startedAt, endedAt: startedAt + 3_600_000, durationSeconds: 3600 } as Session];

    await useApp.getState().loadSessions();

    expect(useApp.getState().sessions.map((s) => s.id)).toEqual([REMOTE_ID]);
  });

  it("adopts the server row and keeps the local hours when duration differs", async () => {
    // Same start: the create landed, then the local timer kept running.
    const startedAt = Date.UTC(2026, 10, 2, 9, 0, 0, 123);
    const localId = uid();
    useApp.setState({
      sessions: [{ ...base, id: localId, startedAt, endedAt: startedAt + 3_600_000, durationSeconds: 3600 } as Session],
    });
    remoteSessions = [{ ...base, id: REMOTE_ID, startedAt, durationSeconds: 0, state: "running", paused: false } as Session];

    await useApp.getState().loadSessions();

    expect(useApp.getState().sessions).toHaveLength(1);
    expect(useApp.getState().sessions[0]).toEqual(
      expect.objectContaining({ id: REMOTE_ID, durationSeconds: 3600, state: "confirmed" })
    );
  });

  it("creates a leftover local draft timer so the server can see it", async () => {
    const localId = uid();
    useApp.setState({
      sessions: [
        {
          id: localId,
          taskId: "",
          projectId: PROJECT_ID,
          billable: false,
          startedAt: Date.now() - 30_000,
          durationSeconds: 0,
          paused: false,
          state: "running",
          isDraft: true,
          notes: [],
        },
      ],
      activeSessionId: localId,
    });

    await useApp.getState().loadSessions();

    expect(queued).toContainEqual(
      expect.objectContaining({
        entity: "sessions",
        action: "create",
        entityId: localId,
      })
    );
  });
});

// ─── Sign-out ────────────────────────────────────────────────────────────────

describe("clearAll", () => {
  it("does not hand one account's preferences to the next", () => {
    useApp.getState().setPreferences({ appUsageTrackingEnabled: true, weeklyTargetHours: 12 });
    expect(useApp.getState().preferencesDirty).toBe(true);

    useApp.getState().clearAll();

    const state = useApp.getState();
    expect(state.preferences).toEqual(DEFAULT_PREFERENCES);
    expect(state.preferencesDirty).toBe(false);
    expect(state.preferencesUpdatedAt).toBeUndefined();
    expect(state.profile).toBeNull();
  });

  it("does not hand one account's unsaved timer note to the next", () => {
    writeSessionNoteDraft("called the client");
    useApp.getState().clearAll();
    expect(readSessionNoteDraft()).toBe("");
  });
});

// ─── Stop ────────────────────────────────────────────────────────────────────

describe("stopSession", () => {
  it("does not bank an unclassified draft", async () => {
    await useApp.getState().startDraftSession(PROJECT_ID);
    expect(await useApp.getState().stopSession()).toBeNull();

    const draft = useApp.getState().sessions[0];
    expect(useApp.getState().activeSessionId).toBe(draft.id);
    expect(draft.state).toBe("running");
    expect(draft.isDraft).toBe(true);
    expect(draft.endedAt).toBeUndefined();
  });

  it("banks the elapsed time of a running session", async () => {
    vi.useFakeTimers();
    const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);
    vi.setSystemTime(t0);
    await useApp.getState().startSession(TASK_ID);

    vi.setSystemTime(t0 + 25 * MIN);
    await useApp.getState().stopSession();

    expect(useApp.getState().sessions[0].durationSeconds).toBe(1500);
  });

  it("keeps notes when a timer is stopped", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    useApp.getState().addSessionNote("Keep this");
    await settleWrites("sessions");
    await useApp.getState().stopSession();

    expect(useApp.getState().sessions[0].notes?.map((note) => note.text)).toEqual(["Keep this"]);
  });
});

// ─── Migration ───────────────────────────────────────────────────────────────

describe("repairStaleResumedAt", () => {
  const base = { id: "s1", taskId: TASK_ID, projectId: PROJECT_ID, durationSeconds: 600 } as unknown as Session;

  it("drops a resumedAt that predates startedAt", () => {
    const [fixed] = repairStaleResumedAt([{ ...base, startedAt: 2000, resumedAt: 1000 }]);
    expect(fixed.resumedAt).toBeUndefined();
    expect(fixed.startedAt).toBe(2000);
  });

  it("leaves a truthful resumedAt alone", () => {
    const [kept] = repairStaleResumedAt([{ ...base, startedAt: 1000, resumedAt: 2000 }]);
    expect(kept.resumedAt).toBe(2000);
  });

  it("leaves rows without resumedAt alone", () => {
    const [kept] = repairStaleResumedAt([{ ...base, startedAt: 1000 }]);
    expect(kept.resumedAt).toBeUndefined();
    expect(kept.startedAt).toBe(1000);
  });
});

// ─── Id routing ──────────────────────────────────────────────────────────────

describe("local id invariant", () => {
  it("keeps uid() shorter than the remote-id threshold", () => {
    // isRemoteId() routes writes by id length (>= 20 means "the server minted
    // it"). If uid() ever reached 20 chars, local rows would be sent to the
    // edge function as updates and 404 straight back out of the store.
    for (let i = 0; i < 2000; i++) expect(uid().length).toBeLessThan(20);
  });
});

// ─── Shared write path ───────────────────────────────────────────────────────

describe("writeEntity", () => {
  const taskWrites = (id: string) => queued.filter((q) => q.entity === "tasks" && q.entityId === id);

  it("holds a timer until an offline task has a server id", async () => {
    online = false;
    const task = await useApp.getState().addTask({ title: "Draft", projectId: PROJECT_ID } as never);
    online = true;

    const session = await useApp.getState().startSession(task.id);

    expect(session).not.toBeNull();
    expect(active().state).toBe("running");
    expect(apiCalls.filter((call) => call.method === "create")).toHaveLength(0);
    expect(queued).toContainEqual(
      expect.objectContaining({
        entity: "sessions",
        action: "create",
        payload: expect.objectContaining({ taskId: task.id }),
      })
    );
  });

  it("starts a timer with the remapped task id once the offline create has landed", async () => {
    online = false;
    const task = await useApp.getState().addTask({ title: "Draft", projectId: PROJECT_ID } as never);
    remapped.set(`tasks:${task.id}`, REMOTE_ID);
    queued.length = 0;
    online = true;

    await useApp.getState().startSession(task.id);

    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "create",
        payload: expect.objectContaining({ taskId: REMOTE_ID, clientKey: expect.any(String) }),
      })
    );
  });

  it("holds a task create until an offline project has a server id", async () => {
    online = false;
    const project = await useApp.getState().addProject({ name: "Offline", color: "#111", billable: false });
    online = true;

    const task = await useApp.getState().addTask({ title: "Draft", projectId: project.id } as never);

    expect(task.projectId).toBe(project.id);
    expect(apiCalls.filter((call) => call.method === "tasks.create")).toHaveLength(0);
    expect(queued).toContainEqual(
      expect.objectContaining({
        entity: "tasks",
        action: "create",
        payload: expect.objectContaining({ projectId: project.id }),
      })
    );
  });

  it("folds an edit into the queued create of a task made offline", async () => {
    // The reported bug: edited right after reconnecting, before the create was
    // sent, the update went out with the local id and the server rejected it
    // with "Invalid task ID".
    online = false;
    const task = await useApp.getState().addTask({ title: "Draft", projectId: PROJECT_ID } as never);
    online = true;

    await useApp.getState().updateTask(task.id, { title: "Renamed" });

    expect(apiCalls.filter((c) => c.method === "tasks.update")).toHaveLength(0);
    expect(taskWrites(task.id).at(-1)).toEqual(
      expect.objectContaining({ action: "update", payload: expect.objectContaining({ title: "Renamed" }) })
    );
    expect(useApp.getState().tasks.find((t) => t.id === task.id)?.title).toBe("Renamed");
  });

  it("unlinks logged time when a task is deleted", async () => {
    useApp.setState({
      sessions: [
        {
          id: REMOTE_ID,
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt: Date.now() - 3_600_000,
          endedAt: Date.now(),
          durationSeconds: 3600,
          paused: true,
          state: "confirmed",
          isDraft: false,
          notes: [],
        } as Session,
      ],
    });

    await useApp.getState().deleteTask(TASK_ID);

    expect(useApp.getState().tasks.some((task) => task.id === TASK_ID)).toBe(false);
    expect(useApp.getState().sessions[0]).toEqual(
      expect.objectContaining({ taskId: "", isDraft: false, state: "confirmed" })
    );
  });

  it("keeps a running timer classified after its task is deleted", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().deleteTask(TASK_ID);
    const session = useApp.getState().sessions.find((row) => row.id === REMOTE_ID);
    expect(session).toEqual(expect.objectContaining({ taskId: "", isDraft: false, state: "running" }));

    apiCalls = [];
    await useApp.getState().finishSession();
    await useApp.getState().confirmSession();
    expect(apiCalls.some((call) => call.method === "update")).toBe(true);
    expect(useApp.getState().sessions.find((row) => row.id === REMOTE_ID)?.state).toBe("confirmed");
  });

  it("creates a stopped session after its task was deleted before the create landed", async () => {
    const release = holdWrites();
    const starting = useApp.getState().startSession(TASK_ID);
    await tick();
    useApp.setState({
      tasks: [],
      sessions: useApp.getState().sessions.map((session) => ({
        ...session,
        taskId: "",
        isDraft: false,
      })),
    });
    const stopping = useApp.getState().stopSession();
    release();
    await starting;
    await stopping;
    expect(apiCalls.some((call) => call.method === "create" || call.method === "update")).toBe(true);
    expect(useApp.getState().sessions[0]?.state).toBe("confirmed");
  });

  it("cancels the queued create when an offline task is deleted online", async () => {
    online = false;
    const task = await useApp.getState().addTask({ title: "Draft", projectId: PROJECT_ID } as never);
    online = true;

    await useApp.getState().deleteTask(task.id);

    expect(apiCalls.filter((c) => c.method === "tasks.delete")).toHaveLength(0);
    expect(taskWrites(task.id).at(-1)?.action).toBe("delete");
  });

  it("skips the server for a local row with nothing queued", async () => {
    useApp.setState({
      tasks: [{ id: "local-only", title: "Mine", projectId: PROJECT_ID, status: "todo", tags: [], createdAt: 1 } as never],
    });

    await useApp.getState().updateTask("local-only", { title: "Still mine" });

    expect(apiCalls).toHaveLength(0);
    expect(queued).toHaveLength(0);
    expect(useApp.getState().tasks[0].title).toBe("Still mine");
  });

  it("queues behind an earlier queued write instead of overtaking it", async () => {
    queued.push({ entity: "tasks", action: "update", entityId: REMOTE_ID, payload: { title: "Older" } });
    useApp.setState({
      tasks: [{ id: REMOTE_ID, title: "Older", projectId: PROJECT_ID, status: "todo", tags: [], createdAt: 1 } as never],
    });

    await useApp.getState().updateTask(REMOTE_ID, { title: "Newer" });

    expect(apiCalls).toHaveLength(0);
    expect(taskWrites(REMOTE_ID).at(-1)?.payload).toEqual(expect.objectContaining({ title: "Newer" }));
  });

  it("archives a task while offline instead of failing", async () => {
    useApp.setState({
      tasks: [{ id: REMOTE_ID, title: "Done", projectId: PROJECT_ID, status: "done", tags: [], createdAt: 1 } as never],
    });
    online = false;

    await useApp.getState().archiveTask(REMOTE_ID);

    expect(useApp.getState().tasks[0].archived).toBe(true);
    expect(taskWrites(REMOTE_ID).at(-1)?.payload).toEqual(expect.objectContaining({ archived: true }));
  });

  it("queues a write the server never answered instead of reporting an error", async () => {
    // Captive portal or Supabase outage: navigator.onLine is still true.
    await useApp.getState().startSession(TASK_ID);
    const id = active().id;
    apiNetworkDown = true;

    await useApp.getState().pauseSession();

    expect(active().state).toBe("paused");
    expect(useApp.getState().error).toBeNull();
    expect(queued).toContainEqual(
      expect.objectContaining({ entity: "sessions", action: "update", entityId: id })
    );
  });
});

// ─── Optimistic timer actions ────────────────────────────────────────────────

/** Let queued microtasks and zero-delay timers run. */
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("timer actions update the screen before the server answers", () => {
  it("shows a running timer while its create is still on the wire", async () => {
    const release = holdWrites();
    const starting = useApp.getState().startSession(TASK_ID);
    expect(active().state).toBe("running");
    release();
    const started = await starting;
    expect(started?.id).toBe(REMOTE_ID);
    expect(active().id).toBe(REMOTE_ID);
  });

  it("shows a pause at once and persists it afterwards", async () => {
    await useApp.getState().startSession(TASK_ID);
    const release = holdWrites();
    const pausing = useApp.getState().pauseSession();
    expect(active().state).toBe("paused");
    release();
    await pausing;
    expect(apiCalls.filter((c) => c.method === "update")).toHaveLength(1);
  });

  it("sends a quick pause and resume in the order they happened", async () => {
    await useApp.getState().startSession(TASK_ID);
    const release = holdWrites();
    void useApp.getState().pauseSession();
    void useApp.getState().resumeSession();
    await tick();
    // Only the pause is on the wire. The resume waits its turn in the lane.
    expect(apiCalls.filter((c) => c.method === "update")).toHaveLength(1);
    release();
    await settleWrites("sessions");
    const states = apiCalls
      .filter((c) => c.method === "update")
      .map((c) => (c.payload as { state: string }).state);
    expect(states).toEqual(["paused", "running"]);
    expect(active().state).toBe("running");
  });

  it("sends a pause made during the create under the id the server minted", async () => {
    const release = holdWrites();
    const starting = useApp.getState().startSession(TASK_ID);
    await tick();
    const pausing = useApp.getState().pauseSession();
    expect(active().state).toBe("paused");
    release();
    await Promise.all([starting, pausing]);
    expect(apiCalls.find((c) => c.method === "update")?.id).toBe(REMOTE_ID);
    expect(active().id).toBe(REMOTE_ID);
    expect(active().state).toBe("paused");
  });

  it("deletes the server row of a timer discarded during its create", async () => {
    const release = holdWrites();
    const starting = useApp.getState().startSession(TASK_ID);
    await tick();
    const discarding = useApp.getState().discardSession();
    expect(useApp.getState().activeSessionId).toBeNull();
    release();
    await Promise.all([starting, discarding]);
    expect(apiCalls.find((c) => c.method === "delete")?.id).toBe(REMOTE_ID);
    expect(useApp.getState().sessions).toHaveLength(0);
    expect(useApp.getState().activeSessionId).toBeNull();
  });

  it("does not create a timer twice when it is confirmed during its create", async () => {
    const release = holdWrites();
    const starting = useApp.getState().startSession(TASK_ID);
    await tick();
    const finishing = useApp.getState().finishSession();
    const confirming = useApp.getState().confirmSession();
    expect(useApp.getState().activeSessionId).toBeNull();
    release();
    await Promise.all([starting, finishing, confirming]);
    expect(apiCalls.filter((c) => c.method === "create")).toHaveLength(1);
    const confirmed = useApp.getState().sessions.filter((s) => s.state === "confirmed");
    expect(confirmed).toHaveLength(1);
    expect(confirmed[0].id).toBe(REMOTE_ID);
  });

  it("puts a pause back when the server refuses it", async () => {
    await useApp.getState().startSession(TASK_ID);
    apiRefusesUpdates = true;
    await useApp.getState().pauseSession();
    expect(active().state).toBe("running");
    expect(useApp.getState().error).toContain("refused");
  });

  it("puts a paused timer back when the server refuses a resume", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().pauseSession();
    const frozenAt = active().frozenAt;
    expect(active().state).toBe("paused");
    expect(frozenAt).toBeGreaterThan(0);

    apiRefusesUpdates = true;
    await useApp.getState().resumeSession();

    expect(active().state).toBe("paused");
    expect(active().paused).toBe(true);
    expect(active().frozenAt).toBe(frozenAt);
    expect(useApp.getState().error).toContain("refused");
  });

  it("puts a finishing timer back when the server refuses going back to the clock", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().finishSession();
    const frozenAt = active().frozenAt;
    expect(active().state).toBe("finishing");

    apiRefusesUpdates = true;
    await useApp.getState().resumeFromFinishing();

    expect(active().state).toBe("finishing");
    expect(active().frozenAt).toBe(frozenAt);
    expect(useApp.getState().error).toContain("refused");
  });

  it("keeps a paused finish in review when going back is refused", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().pauseSession();
    await useApp.getState().finishSession();
    expect(active().finishFromPaused).toBe(true);

    apiRefusesUpdates = true;
    await useApp.getState().resumeFromFinishing();

    expect(active().state).toBe("finishing");
    expect(active().finishFromPaused).toBe(true);
    expect(useApp.getState().error).toContain("refused");
  });

  it("reopens the timer when the server refuses a stop", async () => {
    await useApp.getState().startSession(TASK_ID);
    apiRefusesUpdates = true;
    const result = await useApp.getState().stopSession();
    expect(result).toBeNull();
    expect(useApp.getState().activeSessionId).toBe(REMOTE_ID);
    expect(active().state).toBe("running");
  });

  it("puts a discarded timer back when the server refuses the delete", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    apiRefusesDeletes = true;
    await useApp.getState().discardSession();
    expect(useApp.getState().sessions).toHaveLength(1);
    expect(useApp.getState().activeSessionId).toBe(REMOTE_ID);
    expect(active().state).toBe("running");
    expect(useApp.getState().error).toContain("refused");
  });

  it("puts a deleted draft back when the server refuses the delete", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().saveSessionAsDraft();
    const draft = useApp.getState().sessions[0];
    apiRefusesDeletes = true;
    await useApp.getState().deleteDraftSession(draft.id);
    expect(useApp.getState().sessions.map((session) => session.id)).toEqual([draft.id]);
    expect(useApp.getState().error).toContain("refused");
  });

  it("reopens the timer when the server refuses a confirm", async () => {
    await useApp.getState().startSession(TASK_ID);
    await useApp.getState().finishSession();
    apiRefusesUpdates = true;
    const result = await useApp.getState().confirmSession();
    expect(result).toBeNull();
    expect(useApp.getState().activeSessionId).toBe(REMOTE_ID);
    expect(active().state).toBe("finishing");
  });

  it("does not start another timer while a confirm is still saving", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().finishSession();
    const release = holdWrites();
    const confirming = useApp.getState().confirmSession();
    await tick();
    expect(useApp.getState().activeSessionId).toBeNull();
    expect(await useApp.getState().startSession(TASK_ID)).toBeNull();
    expect(await useApp.getState().startDraftSession()).toBeNull();
    apiRefusesUpdates = true;
    release();
    expect(await confirming).toBeNull();
    expect(useApp.getState().sessions.filter((session) => !session.endedAt && session.state !== "confirmed" && session.state !== "draft")).toHaveLength(1);
    expect(active().state).toBe("finishing");
  });

  it("does not start another timer while a stop is still saving", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    const release = holdWrites();
    const stopping = useApp.getState().stopSession();
    await tick();
    expect(await useApp.getState().startDraftSession()).toBeNull();
    apiRefusesUpdates = true;
    release();
    expect(await stopping).toBeNull();
    expect(active().state).toBe("running");
  });
});

describe("task writes update the screen before the server answers", () => {
  const REMOTE_TASK = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";

  beforeEach(() => {
    useApp.setState({
      tasks: [
        {
          id: REMOTE_TASK,
          title: "Ship it",
          projectId: PROJECT_ID,
          status: "doing",
          tags: [],
          createdAt: Date.now(),
        } as never,
      ],
    });
  });

  it("shows a status change at once", async () => {
    const pending = useApp.getState().setTaskStatus(REMOTE_TASK, "done");
    expect(useApp.getState().tasks[0].status).toBe("done");
    await pending;
    expect(useApp.getState().tasks[0].status).toBe("done");
  });

  it("puts the status back when the server refuses it", async () => {
    apiRefusesUpdates = true;
    const pending = useApp.getState().setTaskStatus(REMOTE_TASK, "done");
    expect(useApp.getState().tasks[0].status).toBe("done");
    await expect(pending).rejects.toThrow("refused");
    expect(useApp.getState().tasks[0].status).toBe("doing");
    expect(useApp.getState().error).toContain("refused");
  });

  it("puts an archived task back when the server refuses the archive", async () => {
    apiRefusesUpdates = true;
    await expect(useApp.getState().archiveTask(REMOTE_TASK)).rejects.toThrow("refused");
    expect(useApp.getState().tasks[0].archived).toBeFalsy();
  });
});

// ─── Incremental session sync ────────────────────────────────────────────────

describe("incremental session sync", () => {
  const T0 = Date.UTC(2026, 0, 1, 9, 0, 0);
  const remoteRow = (n: number, updatedAt: number): Session =>
    ({
      id: `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`,
      taskId: TASK_ID,
      projectId: PROJECT_ID,
      billable: true,
      startedAt: T0 + n * MIN,
      endedAt: T0 + n * MIN + 30_000,
      durationSeconds: 30,
      paused: true,
      state: "confirmed",
      isDraft: false,
      notes: [],
      updatedAt,
    }) as Session;
  const listCalls = () => apiCalls.filter((c) => c.method === "list");

  it("reads everything the first time and remembers where it got to", async () => {
    remoteSessions = [remoteRow(1, T0 + 1000), remoteRow(2, T0 + 2000)];
    await useApp.getState().loadSessions();
    expect(listCalls()[0].payload).toBeUndefined();
    expect(useApp.getState().sessions).toHaveLength(2);
    expect(useApp.getState().sessionsCursor).toBe(T0 + 2000);
    expect(useApp.getState().sessionsFullSyncAt).toBeTypeOf("number");
  });

  it("then reads only what changed, a few minutes back from the cursor", async () => {
    remoteSessions = [remoteRow(1, T0 + 1000), remoteRow(2, T0 + 2000)];
    await useApp.getState().loadSessions();
    apiCalls = [];

    const edited = { ...remoteRow(2, T0 + 60 * MIN), durationSeconds: 99 };
    remoteSessions = [remoteRow(1, T0 + 1000), edited];
    await useApp.getState().loadSessions();

    expect(listCalls()).toHaveLength(1);
    expect((listCalls()[0].payload as { updatedSince: number }).updatedSince).toBe(T0 + 2000 - 5 * MIN);
    const row = useApp.getState().sessions.find((s) => s.id === edited.id);
    expect(row?.durationSeconds).toBe(99);
    expect(useApp.getState().sessions).toHaveLength(2);
    expect(useApp.getState().sessionsCursor).toBe(T0 + 60 * MIN);
  });

  it("falls back to a complete read when a session was deleted elsewhere, and drops it", async () => {
    remoteSessions = [remoteRow(1, T0 + 1000), remoteRow(2, T0 + 2000)];
    await useApp.getState().loadSessions();
    apiCalls = [];

    remoteSessions = [remoteRow(1, T0 + 1000)];
    await useApp.getState().loadSessions();

    expect(listCalls()).toHaveLength(2);
    expect(listCalls()[1].payload).toBeUndefined();
    expect(useApp.getState().sessions.map((s) => s.id)).toEqual([remoteRow(1, 0).id]);
  });

  it("drops an open timer discarded on another device", async () => {
    const startedAt = Date.now() - 120_000;
    const running = {
      id: REMOTE_ID,
      taskId: TASK_ID,
      projectId: PROJECT_ID,
      billable: true,
      startedAt,
      durationSeconds: 0,
      paused: false,
      state: "running",
      isDraft: false,
      notes: [],
      updatedAt: Date.now() - 120_000,
    } as Session;
    remoteSessions = [running];
    await useApp.getState().loadSessions();
    expect(useApp.getState().activeSessionId).toBe(REMOTE_ID);

    remoteSessions = [];
    await useApp.getState().loadSessions();

    expect(useApp.getState().sessions).toEqual([]);
    expect(useApp.getState().activeSessionId).toBeNull();
  });

  it("clears the open timer as soon as a refresh sees it confirmed", async () => {
    const startedAt = Date.now() - 120_000;
    const running = {
      id: REMOTE_ID,
      taskId: TASK_ID,
      projectId: PROJECT_ID,
      billable: true,
      startedAt,
      durationSeconds: 0,
      paused: false,
      state: "running",
      isDraft: false,
      notes: [],
      updatedAt: Date.now() - 120_000,
    } as Session;
    const otherId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const unacked = {
      ...running,
      id: otherId,
      state: "confirmed",
      paused: true,
      endedAt: startedAt + 60_000,
      durationSeconds: 60,
      unacked: true,
      updatedAt: Date.now() - 90_000,
    } as Session;
    useApp.setState({ sessions: [running, unacked], activeSessionId: REMOTE_ID });
    remoteSessions = [
      {
        ...running,
        state: "confirmed",
        paused: true,
        endedAt: startedAt + 90_000,
        durationSeconds: 90,
        updatedAt: Date.now(),
      },
      { ...unacked, unacked: undefined },
    ];

    const release = holdWrites();
    const loading = useApp.getState().loadSessions();
    await tick();
    await tick();
    await tick();
    expect(useApp.getState().sessions.find((session) => session.id === REMOTE_ID)?.state).toBe("confirmed");
    expect(useApp.getState().activeSessionId).toBeNull();
    release();
    await loading;
  });

  it("does not reopen a timer another device already confirmed", async () => {
    const startedAt = Date.now() - 120_000;
    const local = {
      id: REMOTE_ID,
      taskId: TASK_ID,
      projectId: PROJECT_ID,
      billable: true,
      startedAt,
      durationSeconds: 0,
      paused: false,
      state: "running",
      isDraft: false,
      notes: [],
      updatedAt: Date.now() - 30_000,
      unacked: true,
    } as Session;
    useApp.setState({ sessions: [local], activeSessionId: REMOTE_ID });
    remoteSessions = [
      {
        ...local,
        state: "confirmed",
        paused: true,
        endedAt: startedAt + 90_000,
        durationSeconds: 90,
        unacked: undefined,
        updatedAt: Date.now(),
      },
    ];

    await useApp.getState().loadSessions();

    const loaded = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(loaded?.state).toBe("confirmed");
    expect(loaded?.endedAt).toBe(startedAt + 90_000);
    expect(useApp.getState().activeSessionId).toBeNull();
    expect(apiCalls.some((call) => call.method === "update" && (call.payload as { endedAt?: unknown })?.endedAt === null)).toBe(false);
  });

  it("runs a second session refresh after the first one finishes", async () => {
    const startedAt = Date.now() - 120_000;
    const running = {
      id: REMOTE_ID,
      taskId: TASK_ID,
      projectId: PROJECT_ID,
      billable: true,
      startedAt,
      durationSeconds: 0,
      paused: false,
      state: "running",
      isDraft: false,
      notes: [],
      updatedAt: Date.now() - 120_000,
    } as Session;
    remoteSessions = [running];
    const release = holdReads();
    const first = useApp.getState().loadSessions();
    await tick();
    remoteSessions = [
      {
        ...running,
        state: "confirmed",
        paused: true,
        endedAt: startedAt + 90_000,
        durationSeconds: 90,
        updatedAt: Date.now(),
      },
    ];
    const second = useApp.getState().loadSessions();
    release();
    await Promise.all([first, second]);

    expect(useApp.getState().sessions.find((session) => session.id === REMOTE_ID)?.state).toBe("confirmed");
    expect(useApp.getState().activeSessionId).toBeNull();
  });

  it("keeps a session that only exists on this device through a complete read", async () => {
    remoteSessions = [remoteRow(1, T0 + 1000)];
    const local = { ...remoteRow(9, 0), id: uid() };
    useApp.setState({ sessions: [local] });
    await useApp.getState().loadSessions();
    expect(useApp.getState().sessions.map((s) => s.id)).toContain(local.id);
  });

  it("treats a server without delta support as a complete read", async () => {
    remoteSessions = [remoteRow(1, T0 + 1000)];
    await useApp.getState().loadSessions();
    serverSupportsDelta = false;
    remoteSessions = [remoteRow(1, T0 + 1000), remoteRow(3, T0 + 3000)];
    await useApp.getState().loadSessions();
    expect(useApp.getState().sessions).toHaveLength(2);
  });

  it("reads everything again once a day has passed since the last complete read", async () => {
    remoteSessions = [remoteRow(1, T0 + 1000)];
    await useApp.getState().loadSessions();
    useApp.setState({ sessionsFullSyncAt: Date.now() - 25 * 60 * MIN });
    apiCalls = [];
    await useApp.getState().loadSessions();
    expect(listCalls()[0].payload).toBeUndefined();
  });
});

describe("reopened drafts stay timers", () => {
  it("clears the draft end when review goes back to the timer", async () => {
    const startedAt = Date.now() - 120_000;
    const endedAt = startedAt + 60_000;
    const draft: Session = {
      id: REMOTE_ID,
      taskId: "",
      projectId: PROJECT_ID,
      billable: false,
      startedAt,
      endedAt,
      durationSeconds: 60,
      paused: true,
      state: "draft",
      isDraft: true,
      notes: [],
    };
    useApp.setState({ sessions: [draft], activeSessionId: null });

    await useApp.getState().reviewDraftSession(draft.id);
    expect(useApp.getState().sessions[0]?.endedAt).toBeUndefined();

    await useApp.getState().resumeFromFinishing();
    const resumed = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(resumed?.state).toBe("running");
    expect(resumed?.endedAt).toBeUndefined();
    expect(useApp.getState().activeSessionId).toBe(REMOTE_ID);
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        id: REMOTE_ID,
        payload: expect.objectContaining({ state: "running", endedAt: null, frozenAt: null }),
      })
    );
  });

  it("does not open a draft while another timer is still open", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    const running = active();
    const draft: Session = {
      id: "draft-review-1",
      taskId: "",
      projectId: PROJECT_ID,
      billable: false,
      startedAt: Date.now() - 60_000,
      endedAt: Date.now(),
      durationSeconds: 60,
      paused: true,
      state: "draft",
      isDraft: true,
      notes: [],
    };
    useApp.setState({ sessions: [...useApp.getState().sessions, draft], error: null });

    expect(await useApp.getState().reviewDraftSession(draft.id)).toBe(false);

    expect(useApp.getState().activeSessionId).toBe(running.id);
    expect(useApp.getState().sessions.find((session) => session.id === running.id)?.state).toBe("running");
    expect(useApp.getState().sessions.find((session) => session.id === draft.id)?.state).toBe("draft");
    expect(useApp.getState().error).toContain("open timer");
  });

  it("does not review a saved draft when the open-timer check fails", async () => {
    const draft: Session = {
      id: REMOTE_ID,
      taskId: TASK_ID,
      projectId: PROJECT_ID,
      billable: false,
      startedAt: Date.now() - 60_000,
      durationSeconds: 60,
      paused: true,
      state: "draft",
      isDraft: false,
      frozenAt: Date.now(),
      notes: [],
    };
    useApp.setState({ sessions: [draft], activeSessionId: null, error: null });
    apiListFails = true;

    expect(await useApp.getState().reviewDraftSession(draft.id)).toBe(false);
    expect(useApp.getState().sessions[0]?.state).toBe("draft");
    expect(useApp.getState().activeSessionId).toBeNull();
    expect(useApp.getState().error).toBeTruthy();
  });

  it("does not review a draft when the server already has an open timer", async () => {
    const draftId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: TASK_ID,
        projectId: PROJECT_ID,
        billable: false,
        startedAt: Date.now() - 30_000,
        durationSeconds: 30,
        paused: false,
        state: "running",
        notes: [],
      },
      {
        id: draftId,
        taskId: "",
        projectId: PROJECT_ID,
        billable: false,
        startedAt: Date.now() - 60_000,
        endedAt: Date.now(),
        durationSeconds: 60,
        paused: true,
        state: "draft",
        isDraft: true,
        notes: [],
      },
    ];
    useApp.setState({
      sessions: [remoteSessions[1] as Session],
      activeSessionId: null,
      error: null,
    });

    expect(await useApp.getState().reviewDraftSession(draftId)).toBe(false);
    expect(useApp.getState().activeSessionId).toBe(REMOTE_ID);
    expect(useApp.getState().sessions.find((session) => session.id === draftId)?.state).toBe("draft");
    expect(useApp.getState().error).toContain("open timer");
  });

  it("clears a stale pause stamp when a running timer is loaded", async () => {
    const startedAt = Date.now() - 120_000;
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: TASK_ID,
        projectId: PROJECT_ID,
        billable: true,
        startedAt,
        resumedAt: startedAt + 60_000,
        durationSeconds: 60,
        paused: false,
        state: "running",
        isDraft: false,
        frozenAt: startedAt + 30_000,
        notes: [],
        updatedAt: Date.now(),
      } as Session,
    ];
    remoteTasks = [{ id: TASK_ID, title: "Write the report", projectId: PROJECT_ID, status: "doing" }];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadSessions();

    const loaded = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(loaded?.state).toBe("running");
    expect(loaded?.frozenAt).toBeUndefined();
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        id: REMOTE_ID,
        payload: expect.objectContaining({ frozenAt: null }),
      })
    );
  });

  it("reopens a running timer the server still marks as ended", async () => {
    const startedAt = Date.now() - 120_000;
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: "",
        projectId: PROJECT_ID,
        billable: false,
        startedAt,
        endedAt: startedAt + 60_000,
        durationSeconds: 60,
        paused: false,
        state: "running",
        isDraft: true,
        notes: [],
        updatedAt: startedAt,
      } as Session,
    ];
    remoteTasks = [];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadAll();

    const reopened = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(reopened?.state).toBe("running");
    expect(reopened?.endedAt).toBeUndefined();
    expect(useApp.getState().activeSessionId).toBe(REMOTE_ID);
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        id: REMOTE_ID,
        payload: expect.objectContaining({ endedAt: null }),
      })
    );
  });

  it("keeps the task when a classified timer is saved as a draft and reviewed", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().saveSessionAsDraft();
    const draft = useApp.getState().sessions[0];
    expect(draft?.state).toBe("draft");
    expect(draft?.endedAt).toBeUndefined();
    expect(draft?.taskId).toBe(TASK_ID);

    expect(await useApp.getState().reviewDraftSession(draft!.id)).toBe(true);
    const reviewed = useApp.getState().sessions[0];
    expect(reviewed?.state).toBe("finishing");
    expect(reviewed?.isDraft).toBe(false);
    expect(reviewed?.taskId).toBe(TASK_ID);

    const logged = await useApp.getState().confirmSession();
    expect(logged?.state).toBe("confirmed");
    expect(useApp.getState().tasks).toHaveLength(1);
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        payload: expect.objectContaining({ state: "confirmed" }),
      })
    );
  });

  it("keeps a saved timer classified after going back to the timer and reloading", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().saveSessionAsDraft();
    const draft = useApp.getState().sessions[0];
    expect(draft?.taskId).toBe(TASK_ID);

    await useApp.getState().reviewDraftSession(draft!.id);
    await settleWrites("sessions");
    await useApp.getState().resumeFromFinishing();
    await settleWrites("sessions");

    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        payload: expect.objectContaining({ state: "draft", isDraft: false }),
      })
    );
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        payload: expect.objectContaining({ state: "finishing", isDraft: false, endedAt: null }),
      })
    );
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        payload: expect.objectContaining({ state: "running", isDraft: false, endedAt: null }),
      })
    );

    const local = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(local?.isDraft).toBe(false);

    // The server still has the draft flag from the save. A reload must not
    // turn the running timer back into an unclassified draft.
    remoteSessions = [
      {
        ...local!,
        isDraft: true,
        state: "running",
        paused: false,
        endedAt: undefined,
        updatedAt: Date.now() + 1_000,
        unacked: undefined,
      } as Session,
    ];
    remoteTasks = [{ id: TASK_ID, title: "Write the report", projectId: PROJECT_ID, status: "doing" }];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];
    useApp.setState({ sessions: [], activeSessionId: null });

    await useApp.getState().loadAll();

    const loaded = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(loaded?.isDraft).toBe(false);
    expect(loaded?.taskId).toBe(TASK_ID);
    expect(loaded?.state).toBe("running");
    expect(useApp.getState().activeSessionId).toBe(REMOTE_ID);
  });

  it("keeps a deleted-task timer classified when it is saved as a draft", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().deleteTask(TASK_ID);
    await settleWrites("sessions");
    expect(active().taskId).toBe("");
    expect(active().isDraft).toBe(false);

    await useApp.getState().saveSessionAsDraft();
    const draft = useApp.getState().sessions[0];
    expect(draft?.state).toBe("draft");
    expect(draft?.isDraft).toBe(false);

    await useApp.getState().reviewDraftSession(draft!.id);
    const reviewed = useApp.getState().sessions[0];
    expect(reviewed?.state).toBe("finishing");
    expect(reviewed?.isDraft).toBe(false);
  });

  it("puts a draft back when the server refuses the review", async () => {
    const draft: Session = {
      id: REMOTE_ID,
      taskId: "",
      projectId: PROJECT_ID,
      billable: false,
      startedAt: Date.now() - 60_000,
      endedAt: Date.now(),
      durationSeconds: 60,
      paused: true,
      state: "draft",
      isDraft: true,
      notes: [],
    };
    useApp.setState({ sessions: [draft], activeSessionId: null, error: null });
    apiRefusesSessionUpdates = true;

    expect(await useApp.getState().reviewDraftSession(draft.id)).toBe(false);
    expect(useApp.getState().activeSessionId).toBeNull();
    expect(useApp.getState().sessions[0]?.state).toBe("draft");
    expect(useApp.getState().error).toContain("refused");
  });
});

describe("draft expiry and AI tracking", () => {
  const DAY = 24 * 60 * MIN;

  function bankedDraft(id: string, frozenAt: number): Session {
    return {
      id,
      taskId: "",
      projectId: "",
      billable: false,
      startedAt: frozenAt - MIN,
      durationSeconds: 60,
      paused: true,
      state: "draft",
      isDraft: true,
      frozenAt,
      notes: [],
    };
  }

  it("deletes a banked draft without opening it", async () => {
    const draft = bankedDraft("draft-keep", Date.now());
    useApp.setState({ sessions: [draft], activeSessionId: null });
    await useApp.getState().deleteDraftSession(draft.id);
    expect(useApp.getState().sessions).toHaveLength(0);
    expect(useApp.getState().activeSessionId).toBeNull();
  });

  it("prunes drafts older than seven days and keeps newer ones", async () => {
    const now = Date.now();
    useApp.setState({
      sessions: [
        bankedDraft("old-draft", now - 8 * DAY),
        bankedDraft("fresh-draft", now - 2 * DAY),
      ],
    });
    await useApp.getState().pruneExpiredDrafts();
    expect(useApp.getState().sessions.map((s) => s.id)).toEqual(["fresh-draft"]);
  });

  it("does not review a draft that has already expired", async () => {
    const draft = bankedDraft(REMOTE_ID, Date.now() - 8 * DAY);
    useApp.setState({ sessions: [draft], activeSessionId: null, error: null });
    expect(await useApp.getState().reviewDraftSession(draft.id)).toBe(false);
    expect(useApp.getState().sessions[0]?.state).toBe("draft");
    expect(useApp.getState().error).toContain("expired");
  });

  it("prunes an expired draft when sessions reload", async () => {
    const draft = bankedDraft(REMOTE_ID, Date.now() - 8 * DAY);
    useApp.setState({ sessions: [draft], activeSessionId: null });
    remoteSessions = [draft];
    await useApp.getState().loadSessions();
    await settleWrites("sessions");
    expect(useApp.getState().sessions.map((session) => session.id)).toEqual([]);
  });

  it("does not record AI work when tracking is off", async () => {
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, agentTrackingEnabled: false },
      agentRuns: {},
    });
    await useApp.getState().startSession(TASK_ID);
    useApp.getState().beginAgentRun({ runId: "run-off", agent: "claude-code", label: "refactor" });
    useApp.getState().endAgentRun("run-off", "ok");
    expect(active().agentSegments ?? []).toHaveLength(0);
  });

  it("records AI work on the session when tracking is on", async () => {
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, agentTrackingEnabled: true },
      agentRuns: {},
    });
    await useApp.getState().startSession(TASK_ID);
    useApp.getState().beginAgentRun({ runId: "run-on", agent: "claude-code", label: "refactor" });
    useApp.getState().endAgentRun("run-on", "ok");
    expect(active().agentSegments).toEqual([
      expect.objectContaining({ runId: "run-on", agent: "claude-code", label: "refactor", status: "ok" }),
    ]);
  });

  it("keeps an agent draft when the server refuses to store it", async () => {
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, agentTrackingEnabled: true },
      agentRuns: {},
      sessions: [],
      activeSessionId: null,
    });
    apiRefusesSessionCreates = true;
    useApp.getState().beginAgentRun({
      runId: "run-draft",
      agent: "claude-code",
      startedAt: Date.now() - 120_000,
    });
    useApp.getState().endAgentRun("run-draft", "ok");
    await settleWrites("sessions");
    expect(useApp.getState().sessions).toHaveLength(1);
    expect(useApp.getState().sessions[0].state).toBe("draft");
    expect(useApp.getState().sessions[0].source).toBe("agent_run");
    expect(useApp.getState().error).toContain("refused");
  });
});

describe("refused writes roll back", () => {
  it("puts an idle pause back when the server refuses it", async () => {
    await useApp.getState().startSession(TASK_ID);
    apiRefusesUpdates = true;
    await useApp.getState().pauseSessionForIdle(300);
    expect(active().state).toBe("running");
    expect(useApp.getState().pendingIdleRecoverySessionId).toBeNull();
    expect(useApp.getState().error).toContain("refused");
  });

  it("returns null and restores the idle prompt when resolution is refused", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().pauseSessionForIdle(300);
    apiRefusesUpdates = true;
    const summary = await useApp.getState().resolveIdleRecovery("count_as_work");
    expect(summary).toBeNull();
    expect(useApp.getState().pendingIdleRecoverySessionId).toBeTruthy();
    expect(active().pendingIdleRecovery?.status).toBe("pending");
  });

  it("puts a classified draft back when the server refuses it", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().saveSessionAsDraft();
    const draft = useApp.getState().sessions[0];
    await useApp.getState().reviewDraftSession(draft.id);
    await settleWrites("sessions");
    apiRefusesUpdates = true;
    expect(await useApp.getState().classifyDraftSession(TASK_ID, PROJECT_ID, false)).toBe(false);
    expect(active().billable).toBe(true);
    expect(active().isDraft).toBe(false);
    expect(active().taskId).toBe(TASK_ID);
    expect(useApp.getState().error).toContain("refused");
  });

  it("does not confirm a draft when classify is refused", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    useApp.setState({
      sessions: useApp.getState().sessions.map((session) => ({
        ...session,
        taskId: "",
        projectId: "",
        isDraft: true,
        state: "finishing",
      })),
    });
    apiRefusesClassify = true;
    const classified = await useApp.getState().classifyDraftSession(TASK_ID, PROJECT_ID, false);
    expect(classified).toBe(false);
    expect(active().isDraft).toBe(true);
    expect(active().taskId).toBeFalsy();
    apiCalls = [];
    if (classified) await useApp.getState().confirmSession();
    expect(apiCalls.some((call) => call.method === "update" && (call.payload as { state?: string })?.state === "confirmed")).toBe(false);
    expect(useApp.getState().sessions[0].state).not.toBe("confirmed");
  });

  it("does not confirm while a refused classify is still on the wire", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    useApp.setState({
      sessions: useApp.getState().sessions.map((session) => ({
        ...session,
        taskId: "",
        projectId: "",
        isDraft: true,
        state: "finishing",
      })),
    });
    const release = holdWrites();
    apiRefusesClassify = true;
    const classifying = useApp.getState().classifyDraftSession(TASK_ID, PROJECT_ID, false);
    const confirming = useApp.getState().confirmSession();
    release();
    expect(await classifying).toBe(false);
    expect(await confirming).toBeNull();
    expect(useApp.getState().sessions[0].state).not.toBe("confirmed");
    expect(useApp.getState().sessions[0].taskId).toBeFalsy();
    expect(apiCalls.some((call) => call.method === "update" && (call.payload as { state?: string })?.state === "confirmed")).toBe(false);
  });

  it("puts a note back when the server refuses it", async () => {
    await useApp.getState().startSession(TASK_ID);
    apiRefusesUpdates = true;
    expect(await useApp.getState().addSessionNote("Keep this")).toBe(false);
    expect(active().notes ?? []).toHaveLength(0);
    expect(useApp.getState().error).toContain("refused");
  });
});

describe("sessions on a task with no project", () => {
  it("persists confirm instead of leaving the server row running", async () => {
    useApp.setState({
      tasks: [
        {
          id: TASK_ID,
          title: "Loose work",
          projectId: null,
          status: "doing",
          tags: [],
          createdAt: Date.now(),
        } as never,
      ],
    });
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    expect(active().isDraft).toBe(false);
    apiCalls = [];
    await useApp.getState().finishSession();
    await useApp.getState().confirmSession();
    expect(apiCalls.some((call) => call.method === "update")).toBe(true);
    expect(useApp.getState().sessions[0].state).toBe("confirmed");
    expect(useApp.getState().activeSessionId).toBeNull();
  });

  it("creates a stopped session that has a task and no project", async () => {
    useApp.setState({
      tasks: [
        {
          id: TASK_ID,
          title: "Loose work",
          projectId: null,
          status: "doing",
          tags: [],
          createdAt: Date.now(),
        } as never,
      ],
    });
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    apiCalls = [];
    await useApp.getState().stopSession();
    expect(apiCalls.some((call) => call.method === "update")).toBe(true);
    expect(useApp.getState().sessions[0].state).toBe("confirmed");
  });
});

describe("companion tags land on the classified task", () => {
  it("copies draft tags onto the task when the draft is classified", async () => {
    await useApp.getState().startDraftSession(PROJECT_ID);
    await settleWrites("sessions");
    const draft = useApp.getState().sessions[0];
    useApp.setState({
      sessions: useApp.getState().sessions.map((session) =>
        session.id === draft.id ? { ...session, selectedTags: ["design"] } : session
      ),
    });
    expect(await useApp.getState().classifyDraftSession(TASK_ID, PROJECT_ID, false)).toBe(true);
    expect(useApp.getState().tasks.find((task) => task.id === TASK_ID)?.tags).toContain("design");
  });
});

describe("local drafts persist when stopped", () => {
  it("updates a classified draft on the server when it is stopped", async () => {
    await useApp.getState().startDraftSession(PROJECT_ID);
    await settleWrites("sessions");
    await useApp.getState().classifyDraftSession(TASK_ID, PROJECT_ID, true);
    await settleWrites("sessions");
    apiCalls = [];
    await useApp.getState().stopSession();
    expect(apiCalls.some((call) => call.method === "update")).toBe(true);
    expect(useApp.getState().sessions[0].state).toBe("confirmed");
  });
});

describe("idle recovery stays in charge of the timer", () => {
  it("does not resume, finish, or stop while a gap is unresolved", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().pauseSessionForIdle(300);
    expect(active().state).toBe("paused");

    await useApp.getState().resumeSession();
    expect(active().state).toBe("paused");

    await useApp.getState().finishSession();
    expect(active().state).toBe("paused");

    expect(await useApp.getState().stopSession()).toBeNull();
    expect(active().state).toBe("paused");
    expect(useApp.getState().pendingIdleRecoverySessionId).toBeTruthy();
  });

  it("restores the idle prompt pointer after sessions reload", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().pauseSessionForIdle(300);
    const paused = { ...active() };
    useApp.setState({ pendingIdleRecoverySessionId: null, sessions: [] });
    remoteSessions = [paused];

    await useApp.getState().loadSessions();

    expect(useApp.getState().pendingIdleRecoverySessionId).toBe(paused.id);
  });
});

describe("deleteProject mirrors the server cascade", () => {
  it("drops the project's tasks and unlinks logged time", async () => {
    useApp.setState({
      sessions: [
        {
          id: REMOTE_ID,
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt: Date.now() - 3_600_000,
          endedAt: Date.now(),
          durationSeconds: 3600,
          paused: true,
          state: "confirmed",
          isDraft: false,
          notes: [],
        } as Session,
      ],
    });

    await useApp.getState().deleteProject(PROJECT_ID);

    expect(useApp.getState().projects.some((project) => project.id === PROJECT_ID)).toBe(false);
    expect(useApp.getState().tasks.some((task) => task.id === TASK_ID)).toBe(false);
    expect(useApp.getState().sessions[0]).toEqual(
      expect.objectContaining({ id: REMOTE_ID, taskId: "", projectId: "", isDraft: false, state: "confirmed" })
    );
  });

  it("keeps already billed hours closed after the project is deleted", async () => {
    const endedAt = new Date(2026, 8, 10, 11).getTime();
    useApp.setState({
      projects: [{ id: PROJECT_ID, name: "Acme", billable: true, billedThrough: "2026-09-15" } as never],
      sessions: [
        {
          id: REMOTE_ID,
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt: endedAt - 3_600_000,
          endedAt,
          durationSeconds: 3600,
          paused: true,
          state: "confirmed",
          isDraft: false,
          notes: [],
        } as Session,
      ],
    });

    await useApp.getState().deleteProject(PROJECT_ID);

    expect(useApp.getState().sessions[0]).toEqual(
      expect.objectContaining({ id: REMOTE_ID, projectId: "", billedThrough: "2026-09-15" })
    );
    expect(apiCalls.some((call) => call.method === "update" && (call.payload as { billedThrough?: string })?.billedThrough === "2026-09-15")).toBe(true);
  });

  it("does not keep a billed stamp the server refused after the project is deleted", async () => {
    const endedAt = new Date(2026, 8, 10, 11).getTime();
    useApp.setState({
      projects: [{ id: PROJECT_ID, name: "Acme", billable: true, billedThrough: "2026-09-15" } as never],
      sessions: [
        {
          id: REMOTE_ID,
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt: endedAt - 3_600_000,
          endedAt,
          durationSeconds: 3600,
          paused: true,
          state: "confirmed",
          isDraft: false,
          notes: [],
        } as Session,
      ],
    });
    apiRefusesSessionUpdates = true;

    await useApp.getState().deleteProject(PROJECT_ID);

    expect(useApp.getState().projects.some((project) => project.id === PROJECT_ID)).toBe(false);
    expect(useApp.getState().sessions[0].billedThrough).toBeUndefined();
    expect(useApp.getState().sessions[0].projectId).toBe("");
  });

  it("rolls a billed stamp back when the server refuses it", async () => {
    useApp.setState({
      sessions: [
        {
          id: REMOTE_ID,
          taskId: "",
          projectId: "",
          billable: true,
          startedAt: Date.now() - 3_600_000,
          endedAt: Date.now(),
          durationSeconds: 3600,
          paused: true,
          state: "confirmed",
          isDraft: false,
          notes: [],
        } as Session,
      ],
    });
    apiRefusesUpdates = true;
    await expect(useApp.getState().markSessionsBilledThrough([REMOTE_ID], "2026-09-15")).rejects.toThrow(/mark time billed/);
    expect(useApp.getState().sessions[0].billedThrough).toBeUndefined();
  });

  it("keeps marking the rest of a loose line when one billed stamp is refused", async () => {
    const first = "11111111-2222-3333-4444-555555555551";
    const second = "11111111-2222-3333-4444-555555555552";
    const third = "11111111-2222-3333-4444-555555555553";
    const hour = (id: string): Session =>
      ({
        id,
        taskId: "",
        projectId: "",
        billable: true,
        startedAt: Date.now() - 3_600_000,
        endedAt: Date.now(),
        durationSeconds: 3600,
        paused: true,
        state: "confirmed",
        isDraft: false,
        notes: [],
      }) as Session;
    useApp.setState({ sessions: [hour(first), hour(second), hour(third)] });
    refuseSessionUpdateOnCall = 2;
    await expect(
      useApp.getState().markSessionsBilledThrough([first, second, third], "2026-09-15")
    ).rejects.toThrow(/mark time billed/);
    expect(useApp.getState().sessions.find((session) => session.id === first)?.billedThrough).toBe("2026-09-15");
    expect(useApp.getState().sessions.find((session) => session.id === second)?.billedThrough).toBeUndefined();
    expect(useApp.getState().sessions.find((session) => session.id === third)?.billedThrough).toBe("2026-09-15");
  });

  it("leaves tasks and sessions alone when the server refuses the delete", async () => {
    const remoteProject = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const remoteTask = "ffffffff-1111-2222-3333-444444444444";
    useApp.setState({
      projects: [{ id: remoteProject, name: "Acme", billable: true } as never],
      tasks: [{ id: remoteTask, title: "Write the report", projectId: remoteProject, status: "doing" } as never],
    });
    apiRefusesUpdates = true;
    await expect(useApp.getState().deleteProject(remoteProject)).rejects.toThrow(/refused/);
    expect(useApp.getState().projects.some((project) => project.id === remoteProject)).toBe(true);
    expect(useApp.getState().tasks.some((task) => task.id === remoteTask)).toBe(true);
  });
});

describe("manual sessions are marked as manual", () => {
  it("stamps source so Game Mode can half-weight the award", async () => {
    const created = await useApp.getState().addManualSession({
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      startedAt: Date.now() - 1_800_000,
      endedAt: Date.now(),
      billable: true,
    });
    expect(created?.source).toBe("manual");
  });

  it("stores a description as a note at the start of the entry", async () => {
    const startedAt = Date.now() - 1_800_000;
    const created = await useApp.getState().addManualSession({
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      startedAt,
      endedAt: startedAt + 1_800_000,
      billable: true,
      description: "Homepage copy",
    });
    expect(created?.notes).toEqual([
      expect.objectContaining({ timestamp: 0, text: "Homepage copy" }),
    ]);
  });

  it("clears a manual log description when the edit sends an empty one", async () => {
    const startedAt = Date.now() - 1_800_000;
    const created = await useApp.getState().addManualSession({
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      startedAt,
      endedAt: startedAt + 1_800_000,
      billable: true,
      description: "Homepage copy",
    });
    const updated = await useApp.getState().updateManualSession(created!.id, {
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      startedAt,
      endedAt: startedAt + 1_800_000,
      billable: true,
      description: "",
    });
    expect(updated?.notes).toEqual([]);
    expect(useApp.getState().sessions.find((session) => session.id === created!.id)?.notes).toEqual([]);
  });

  it("does not move a task that still has other logged hours", async () => {
    const otherProject = "project-2";
    const firstId = "11111111-2222-3333-4444-555555555555";
    const secondId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const startedAt = Date.now() - 3_600_000;
    useApp.setState({
      projects: [
        { id: PROJECT_ID, name: "Acme", billable: true } as never,
        { id: otherProject, name: "Beta", billable: true } as never,
      ],
      sessions: [
        {
          id: firstId,
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt,
          endedAt: startedAt + 1_800_000,
          durationSeconds: 1_800,
          paused: true,
          state: "confirmed",
          isDraft: false,
          notes: [],
        } as Session,
        {
          id: secondId,
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt: startedAt + 1_800_000,
          endedAt: startedAt + 3_600_000,
          durationSeconds: 1_800,
          paused: true,
          state: "confirmed",
          isDraft: false,
          notes: [],
        } as Session,
      ],
    });

    const updated = await useApp.getState().updateManualSession(secondId, {
      projectId: otherProject,
      taskId: TASK_ID,
      startedAt: startedAt + 1_800_000,
      endedAt: startedAt + 3_600_000,
      billable: true,
    });

    expect(updated?.projectId).toBe(otherProject);
    expect(useApp.getState().sessions.find((session) => session.id === firstId)?.projectId).toBe(PROJECT_ID);
    expect(useApp.getState().tasks.find((task) => task.id === TASK_ID)?.projectId).toBe(PROJECT_ID);
  });

  it("moves a task when its only logged hours change project", async () => {
    const otherProject = "project-2";
    const sessionId = "11111111-2222-3333-4444-555555555555";
    const startedAt = Date.now() - 1_800_000;
    useApp.setState({
      projects: [
        { id: PROJECT_ID, name: "Acme", billable: true } as never,
        { id: otherProject, name: "Beta", billable: true } as never,
      ],
      sessions: [
        {
          id: sessionId,
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt,
          endedAt: startedAt + 1_800_000,
          durationSeconds: 1_800,
          paused: true,
          state: "confirmed",
          isDraft: false,
          notes: [],
        } as Session,
      ],
    });

    await useApp.getState().updateManualSession(sessionId, {
      projectId: otherProject,
      taskId: TASK_ID,
      startedAt,
      endedAt: startedAt + 1_800_000,
      billable: true,
    });

    expect(useApp.getState().tasks.find((task) => task.id === TASK_ID)?.projectId).toBe(otherProject);
  });

  it("logs time for a task that has no project", async () => {
    const looseId = "task-loose";
    useApp.setState({
      tasks: [
        ...useApp.getState().tasks,
        {
          id: looseId,
          title: "Inbox",
          projectId: null,
          status: "todo",
          tags: [],
          createdAt: Date.now(),
        } as never,
      ],
    });
    const startedAt = Date.now() - 1_800_000;
    const created = await useApp.getState().addManualSession({
      projectId: "",
      taskId: looseId,
      startedAt,
      endedAt: startedAt + 1_800_000,
      billable: false,
    });
    expect(created?.projectId).toBe("");
    expect(created?.taskId).toBe(looseId);
    expect(created?.billable).toBe(false);

    const updated = await useApp.getState().updateManualSession(created!.id, {
      projectId: "",
      taskId: looseId,
      startedAt,
      endedAt: startedAt + 900_000,
      billable: false,
    });
    expect(updated?.projectId).toBe("");
    expect(updated?.durationSeconds).toBe(900);
  });

  it("refuses a new time log on an archived project", async () => {
    useApp.setState({
      projects: [{ id: PROJECT_ID, name: "Acme", billable: true, archived: true, status: "archived" } as never],
    });
    const startedAt = Date.now() - 1_800_000;
    const created = await useApp.getState().addManualSession({
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      startedAt,
      endedAt: startedAt + 1_800_000,
      billable: true,
    });
    expect(created).toBeNull();
    expect(useApp.getState().error).toBe("That project is archived.");
    expect(useApp.getState().sessions).toEqual([]);
  });

  it("reuses the task when a manual log is retried after the session write fails", async () => {
    const startedAt = Date.now() - 1_800_000;
    const input = {
      projectId: PROJECT_ID,
      taskTitle: "Homepage copy",
      startedAt,
      endedAt: startedAt + 1_800_000,
      billable: true,
    };
    apiRefusesSessionCreates = true;
    expect(await useApp.getState().addManualSession(input)).toBeNull();
    expect(useApp.getState().tasks.filter((task) => task.title === "Homepage copy")).toHaveLength(1);

    apiRefusesSessionCreates = false;
    const created = await useApp.getState().addManualSession(input);
    expect(created?.taskId).toBe(
      useApp.getState().tasks.find((task) => task.title === "Homepage copy")?.id
    );
    expect(useApp.getState().tasks.filter((task) => task.title === "Homepage copy")).toHaveLength(1);
  });

  it("puts the task name back when a time-log edit cannot save the hours", async () => {
    const startedAt = Date.now() - 1_800_000;
    const created = await useApp.getState().addManualSession({
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      startedAt,
      endedAt: startedAt + 1_800_000,
      billable: true,
    });
    expect(created?.id).toBeTruthy();

    apiRefusesSessionUpdates = true;
    const updated = await useApp.getState().updateManualSession(created!.id, {
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      taskTitle: "Renamed report",
      startedAt,
      endedAt: startedAt + 900_000,
      billable: true,
    });

    expect(updated).toBeNull();
    expect(useApp.getState().tasks.find((task) => task.id === TASK_ID)?.title).toBe("Write the report");
    expect(useApp.getState().sessions.find((session) => session.id === created!.id)?.durationSeconds).toBe(1800);
  });
});

describe("loadAll keeps offline creates", () => {
  it("restores a queued task create after a reload dropped it from memory", async () => {
    const localId = "offlinetask";
    useApp.setState({ tasks: [] });
    queued.push({
      entity: "tasks",
      action: "create",
      entityId: localId,
      payload: { title: "Created offline", projectId: PROJECT_ID, status: "todo" },
    });
    remoteTasks = [];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadAll();

    expect(useApp.getState().tasks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: localId, title: "Created offline", projectId: PROJECT_ID }),
      ])
    );
  });

  it("does not drop a local project the server list does not include yet", async () => {
    const localId = "offlineproj";
    useApp.setState({
      projects: [{ id: localId, name: "Offline", billable: false } as never],
    });
    queued.push({
      entity: "projects",
      action: "create",
      entityId: localId,
      payload: { name: "Offline" },
    });
    await useApp.getState().loadAll();
    expect(useApp.getState().projects.some((project) => project.id === localId)).toBe(true);
  });

  it("keeps a queued project delete cascaded when the server still lists the old rows", async () => {
    const projectId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const taskId = "ffffffff-1111-2222-3333-444444444444";
    const endedAt = new Date(2026, 8, 10, 11).getTime();
    useApp.setState({
      projects: [{ id: projectId, name: "Acme", billable: true, billedThrough: "2026-09-15" } as never],
      tasks: [{ id: taskId, title: "Write the report", projectId, status: "doing" } as never],
      sessions: [
        {
          id: REMOTE_ID,
          taskId,
          projectId,
          billable: true,
          startedAt: endedAt - 3_600_000,
          endedAt,
          durationSeconds: 3600,
          paused: true,
          state: "confirmed",
          isDraft: false,
          notes: [],
        } as Session,
      ],
    });
    online = false;
    await useApp.getState().deleteProject(projectId);
    remoteProjects = [{ id: projectId, name: "Acme", billable: true, billedThrough: "2026-09-15" }];
    remoteTasks = [{ id: taskId, title: "Write the report", projectId, status: "doing" }];
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId,
        projectId,
        billable: true,
        startedAt: endedAt - 3_600_000,
        endedAt,
        durationSeconds: 3600,
        paused: true,
        state: "confirmed",
        isDraft: false,
        notes: [],
      } as Session,
    ];

    await useApp.getState().loadAll();

    expect(useApp.getState().projects.some((project) => project.id === projectId)).toBe(false);
    expect(useApp.getState().tasks.some((task) => task.id === taskId)).toBe(false);
    expect(useApp.getState().sessions[0]).toEqual(
      expect.objectContaining({ id: REMOTE_ID, projectId: "", taskId: "", billedThrough: "2026-09-15" })
    );
  });
});

describe("stale running timers", () => {
  it("saves a cache pause the server still has running", async () => {
    const startedAt = Date.now() - 60_000;
    const pausedAt = Date.now() - 5_000;
    useApp.setState({
      sessions: [
        {
          id: REMOTE_ID,
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt,
          durationSeconds: 55,
          paused: true,
          state: "paused",
          isDraft: false,
          notes: [],
          frozenAt: pausedAt,
          updatedAt: pausedAt,
          unacked: true,
        } as Session,
      ],
      activeSessionId: null,
    });
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: TASK_ID,
        projectId: PROJECT_ID,
        billable: true,
        startedAt,
        durationSeconds: 0,
        paused: false,
        state: "running",
        isDraft: false,
        notes: [],
        updatedAt: startedAt,
      } as Session,
    ];
    remoteTasks = [{ id: TASK_ID, title: "Write the report", projectId: PROJECT_ID, status: "doing" }];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadAll();

    expect(useApp.getState().sessions[0]).toEqual(
      expect.objectContaining({ id: REMOTE_ID, state: "paused", paused: true })
    );
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        id: REMOTE_ID,
        payload: expect.objectContaining({ state: "paused", paused: true }),
      })
    );
  });

  it("saves the pause when a timer left running too long is frozen on load", async () => {
    const startedAt = Date.now() - 5 * 60 * 60 * 1000;
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: TASK_ID,
        projectId: PROJECT_ID,
        billable: true,
        startedAt,
        durationSeconds: 0,
        paused: false,
        state: "running",
        isDraft: false,
        notes: [],
      } as Session,
    ];
    remoteTasks = [{ id: TASK_ID, title: "Write the report", projectId: PROJECT_ID, status: "doing" }];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadAll();

    expect(useApp.getState().sessions[0]).toEqual(
      expect.objectContaining({ id: REMOTE_ID, state: "paused", paused: true })
    );
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        id: REMOTE_ID,
        payload: expect.objectContaining({ state: "paused", paused: true }),
      })
    );
  });
});

describe("reload recovers a timer whose create never finished locally", () => {
  it("adopts the server row when the local timer was paused before the create returned", async () => {
    const startedAt = Date.now() - 60_000;
    useApp.setState({
      sessions: [
        {
          id: "localtimer1",
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt,
          durationSeconds: 45,
          paused: true,
          state: "paused",
          isDraft: false,
          notes: [],
          unacked: true,
          updatedAt: Date.now(),
        } as Session,
      ],
      activeSessionId: "localtimer1",
    });
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: TASK_ID,
        projectId: PROJECT_ID,
        billable: true,
        startedAt,
        durationSeconds: 0,
        paused: false,
        state: "running",
        isDraft: false,
        notes: [],
        updatedAt: startedAt,
      } as Session,
    ];
    remoteTasks = [{ id: TASK_ID, title: "Write the report", projectId: PROJECT_ID, status: "doing" }];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadAll();

    expect(useApp.getState().sessions).toHaveLength(1);
    expect(useApp.getState().sessions[0]).toEqual(
      expect.objectContaining({ id: REMOTE_ID, state: "paused", durationSeconds: 45 })
    );
    expect(useApp.getState().activeSessionId).toBe(REMOTE_ID);
  });

  it("queues a create for a classified local timer the server never stored", async () => {
    const startedAt = Date.now() - 30_000;
    useApp.setState({
      sessions: [
        {
          id: "localtimer2",
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt,
          durationSeconds: 12,
          paused: true,
          state: "paused",
          isDraft: false,
          notes: [],
        } as Session,
      ],
      activeSessionId: "localtimer2",
    });
    remoteSessions = [];
    remoteTasks = [{ id: TASK_ID, title: "Write the report", projectId: PROJECT_ID, status: "doing" }];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadAll();

    expect(queued).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ entity: "sessions", action: "create", entityId: "localtimer2" }),
      ])
    );
    expect(useApp.getState().sessions.some((session) => session.id === "localtimer2")).toBe(true);
  });

  it("still queues a local timer when another task started in the same millisecond", async () => {
    const startedAt = Date.now() - 20_000;
    const localTask = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    const otherTask = "ffffffff-1111-2222-3333-444444444444";
    useApp.setState({
      sessions: [
        {
          id: "localtimer3",
          taskId: localTask,
          projectId: PROJECT_ID,
          billable: true,
          startedAt,
          durationSeconds: 8,
          paused: false,
          state: "running",
          isDraft: false,
          notes: [],
        } as Session,
      ],
      activeSessionId: "localtimer3",
    });
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: otherTask,
        projectId: PROJECT_ID,
        billable: true,
        startedAt,
        durationSeconds: 600,
        paused: true,
        state: "confirmed",
        isDraft: false,
        notes: [],
        endedAt: startedAt + 600_000,
      } as Session,
    ];
    remoteTasks = [
      { id: localTask, title: "Write the report", projectId: PROJECT_ID, status: "doing" },
      { id: otherTask, title: "Other work", projectId: PROJECT_ID, status: "todo" },
    ];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadAll();

    expect(queued).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ entity: "sessions", action: "create", entityId: "localtimer3" }),
      ])
    );
    expect(useApp.getState().sessions.some((session) => session.taskId === localTask)).toBe(true);
  });

  it("keeps a note added before the create returned", async () => {
    const startedAt = Date.now() - 45_000;
    useApp.setState({
      sessions: [
        {
          id: "localtimer-note",
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt,
          durationSeconds: 0,
          paused: false,
          state: "running",
          isDraft: false,
          notes: [{ id: "n1", timestamp: 12, text: "called the client" }],
          unacked: true,
          updatedAt: Date.now(),
        } as Session,
      ],
      activeSessionId: "localtimer-note",
    });
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: TASK_ID,
        projectId: PROJECT_ID,
        billable: true,
        startedAt,
        durationSeconds: 0,
        paused: false,
        state: "running",
        isDraft: false,
        notes: [],
        updatedAt: startedAt,
      } as Session,
    ];
    remoteTasks = [{ id: TASK_ID, title: "Write the report", projectId: PROJECT_ID, status: "doing" }];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadAll();

    expect(useApp.getState().sessions).toHaveLength(1);
    expect(useApp.getState().sessions[0]).toEqual(
      expect.objectContaining({
        id: REMOTE_ID,
        notes: [expect.objectContaining({ text: "called the client" })],
      })
    );
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        id: REMOTE_ID,
        payload: expect.objectContaining({
          notes: [expect.objectContaining({ text: "called the client" })],
        }),
      })
    );
  });

  it("keeps a banked draft note after the create returned", async () => {
    const startedAt = Date.now() - 90_000;
    useApp.setState({
      sessions: [
        {
          id: "localdraft-note",
          taskId: "",
          projectId: PROJECT_ID,
          billable: false,
          startedAt,
          endedAt: startedAt + 60_000,
          durationSeconds: 60,
          paused: true,
          state: "draft",
          isDraft: true,
          notes: [{ id: "n2", timestamp: 20, text: "left a voicemail" }],
          unacked: true,
          updatedAt: Date.now(),
        } as Session,
      ],
    });
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: "",
        projectId: PROJECT_ID,
        billable: false,
        startedAt,
        endedAt: startedAt + 60_000,
        durationSeconds: 60,
        paused: true,
        state: "draft",
        isDraft: true,
        notes: [],
        updatedAt: startedAt,
      } as Session,
    ];
    remoteTasks = [{ id: TASK_ID, title: "Write the report", projectId: PROJECT_ID, status: "doing" }];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadAll();

    expect(useApp.getState().sessions).toHaveLength(1);
    expect(useApp.getState().sessions[0]).toEqual(
      expect.objectContaining({
        id: REMOTE_ID,
        state: "draft",
        notes: [expect.objectContaining({ text: "left a voicemail" })],
      })
    );
  });

  it("does not queue another create when two server rows share the local start", async () => {
    const startedAt = Date.now() - 20_000;
    useApp.setState({
      sessions: [
        {
          id: "localtimer3",
          taskId: TASK_ID,
          projectId: PROJECT_ID,
          billable: true,
          startedAt,
          durationSeconds: 8,
          paused: true,
          state: "paused",
          isDraft: false,
          notes: [],
        } as Session,
      ],
    });
    remoteSessions = [
      {
        id: REMOTE_ID,
        taskId: TASK_ID,
        projectId: PROJECT_ID,
        billable: true,
        startedAt,
        durationSeconds: 0,
        paused: false,
        state: "running",
        isDraft: false,
        notes: [],
      } as Session,
      {
        id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        taskId: TASK_ID,
        projectId: PROJECT_ID,
        billable: true,
        startedAt,
        durationSeconds: 0,
        paused: false,
        state: "running",
        isDraft: false,
        notes: [],
      } as Session,
    ];

    await useApp.getState().loadAll();

    expect(queued.some((op) => op.entity === "sessions" && op.action === "create")).toBe(false);
  });
});

describe("reload keeps a session edit the server has not stored yet", () => {
  it("does not put a paused timer back to running", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    const started = active();
    await useApp.getState().pauseSession();
    const paused = useApp.getState().sessions.find((session) => session.id === started.id || session.id === REMOTE_ID);
    expect(paused?.state).toBe("paused");
    expect(paused?.updatedAt).toBeGreaterThan(started.updatedAt ?? 0);

    remoteSessions = [
      {
        ...paused!,
        state: "running",
        paused: false,
        updatedAt: (paused!.updatedAt ?? Date.now()) - 10_000,
      },
    ];
    remoteTasks = [{ id: TASK_ID, title: "Write the report", projectId: PROJECT_ID, status: "doing" }];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadAll();
    const kept = useApp.getState().sessions.find((session) => session.id === paused!.id);
    expect(kept?.state).toBe("paused");
    expect(kept?.paused).toBe(true);
  });

  it("keeps an unacked pause when the server clock is ahead of this device", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().pauseSession();
    const paused = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(paused?.state).toBe("paused");

    useApp.setState({
      sessions: [{ ...paused!, unacked: true }],
    });
    remoteSessions = [
      {
        ...paused!,
        state: "running",
        paused: false,
        unacked: undefined,
        updatedAt: (paused!.updatedAt ?? Date.now()) + 60_000,
      },
    ];
    remoteTasks = [{ id: TASK_ID, title: "Write the report", projectId: PROJECT_ID, status: "doing" }];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];

    await useApp.getState().loadAll();
    const kept = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(kept?.state).toBe("paused");
    expect(kept?.paused).toBe(true);
  });

  it("shows an error when the server refuses an unacked session edit on reload", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().pauseSession();
    const paused = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(paused?.state).toBe("paused");

    useApp.setState({
      sessions: [{ ...paused!, unacked: true }],
      error: null,
    });
    remoteSessions = [
      {
        ...paused!,
        state: "running",
        paused: false,
        unacked: undefined,
        updatedAt: (paused!.updatedAt ?? Date.now()) + 60_000,
      },
    ];
    remoteTasks = [{ id: TASK_ID, title: "Write the report", projectId: PROJECT_ID, status: "doing" }];
    remoteProjects = [{ id: PROJECT_ID, name: "Acme", billable: true }];
    apiRefusesSessionUpdates = true;

    await useApp.getState().loadAll();
    const kept = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(kept?.state).toBe("paused");
    expect(kept?.unacked).toBe(true);
    expect(useApp.getState().error).toContain("refused");
  });
});

describe("idle return persists while the create is in flight", () => {
  it("writes returnedAt after the server mints the session id", async () => {
    const release = holdWrites();
    const starting = useApp.getState().startSession(TASK_ID);
    await tick();
    const pausing = useApp.getState().pauseSessionForIdle(300);
    await tick();
    useApp.getState().markIdleReturn(300);
    expect(active().pendingIdleRecovery?.returnedAt).toBeTruthy();
    release();
    await starting;
    await pausing;
    await settleWrites("sessions");
    expect(
      apiCalls.some(
        (call) =>
          call.method === "update" &&
          (call.payload as { pendingIdleRecovery?: { returnedAt?: number } })?.pendingIdleRecovery?.returnedAt
      )
    ).toBe(true);
  });

  it("rolls back returnedAt when the server refuses the idle return", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().pauseSessionForIdle(300);
    expect(active().pendingIdleRecovery?.returnedAt).toBeUndefined();

    apiRefusesSessionUpdates = true;
    useApp.getState().markIdleReturn(300);
    await settleWrites("sessions");

    expect(active().pendingIdleRecovery?.status).toBe("pending");
    expect(active().pendingIdleRecovery?.returnedAt).toBeUndefined();
  });
});

describe("load waits for in-flight task writes", () => {
  it("keeps a task edit that is still on the wire", async () => {
    const remoteId = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    useApp.setState({
      tasks: [
        {
          id: remoteId,
          title: "Write the report",
          projectId: PROJECT_ID,
          status: "doing",
          tags: [],
          createdAt: Date.now(),
        } as never,
      ],
    });
    remoteTasks = [
      { id: remoteId, title: "Write the report", projectId: PROJECT_ID, status: "doing" },
    ];
    let release!: () => void;
    holdTaskWrites = new Promise<void>((resolve) => {
      release = resolve;
    });

    const saving = useApp.getState().updateTask(remoteId, { title: "Edited title" });
    await tick();
    expect(useApp.getState().tasks.find((task) => task.id === remoteId)?.title).toBe("Edited title");
    expect(queued).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ entity: "tasks", action: "update", entityId: remoteId }),
      ])
    );

    const loading = useApp.getState().loadTasks();
    await tick();
    expect(useApp.getState().tasks.find((task) => task.id === remoteId)?.title).toBe("Edited title");

    remoteTasks = [
      { id: remoteId, title: "Edited title", projectId: PROJECT_ID, status: "doing" },
    ];
    release();
    holdTaskWrites = null;
    await saving;
    await loading;
    expect(useApp.getState().tasks.find((task) => task.id === remoteId)?.title).toBe("Edited title");
    expect(queued.filter((op) => op.entityId === remoteId)).toHaveLength(0);
  });
});

describe("paused timers keep the pause as their end", () => {
  it("confirms a paused timer at the pause, even after a long break", async () => {
    vi.useFakeTimers();
    const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);
    vi.setSystemTime(t0);
    await useApp.getState().startSession(TASK_ID);

    vi.setSystemTime(t0 + 10 * MIN);
    await useApp.getState().pauseSession();
    vi.setSystemTime(t0 + 30 * MIN);
    await useApp.getState().resumeSession();
    vi.setSystemTime(t0 + 40 * MIN);
    await useApp.getState().pauseSession();
    const frozenAt = active().frozenAt;
    expect(frozenAt).toBe(t0 + 40 * MIN);

    vi.setSystemTime(t0 + 50 * MIN);
    await useApp.getState().finishSession();
    const logged = await useApp.getState().confirmSession();

    expect(logged?.durationSeconds).toBe(20 * 60);
    expect(logged?.endedAt).toBe(frozenAt);
  });

  it("still pulls a legacy late confirm back to the logged duration", async () => {
    vi.useFakeTimers();
    const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);
    vi.setSystemTime(t0);
    await useApp.getState().startSession(TASK_ID);
    useApp.setState({
      sessions: useApp.getState().sessions.map((session) => ({ ...session, timelineVersion: 1 })),
    });

    vi.setSystemTime(t0 + 30 * MIN);
    await useApp.getState().pauseSession();
    vi.setSystemTime(t0 + 3 * 60 * MIN);
    await useApp.getState().finishSession();
    const logged = await useApp.getState().confirmSession();

    expect(logged?.durationSeconds).toBe(30 * 60);
    expect(logged?.endedAt).toBe(t0 + 30 * MIN);
  });

  it("stops a paused timer at the pause, not at the later stop click", async () => {
    vi.useFakeTimers();
    const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);
    vi.setSystemTime(t0);
    await useApp.getState().startSession(TASK_ID);

    vi.setSystemTime(t0 + 30 * MIN);
    await useApp.getState().pauseSession();
    const frozenAt = active().frozenAt;

    vi.setSystemTime(t0 + 3 * 60 * MIN);
    const stopped = await useApp.getState().stopSession();

    expect(stopped?.durationSeconds).toBe(30 * 60);
    expect(stopped?.endedAt).toBe(frozenAt);
    expect(stopped?.frozenAt).toBeUndefined();
  });

  it("keeps an adjusted start and end when the finish sheet logs the hours", async () => {
    vi.useFakeTimers();
    const t0 = Date.UTC(2026, 0, 1, 9, 0, 0);
    vi.setSystemTime(t0);
    await useApp.getState().startSession(TASK_ID);
    vi.setSystemTime(t0 + 10 * MIN);
    await useApp.getState().addSessionNote("called the client");
    vi.setSystemTime(t0 + 90 * MIN);
    await useApp.getState().finishSession();

    const startedAt = t0 + 15 * MIN;
    const endedAt = t0 + 75 * MIN;
    const logged = await useApp.getState().confirmSession(60 * 60, { startedAt, endedAt });

    expect(logged?.startedAt).toBe(startedAt);
    expect(logged?.endedAt).toBe(endedAt);
    expect(logged?.durationSeconds).toBe(60 * 60);
    expect(logged?.notes?.[0]?.timestamp).toBe(0);
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "update",
        payload: expect.objectContaining({ startedAt, endedAt, durationSeconds: 60 * 60 }),
      })
    );
  });

  it("keeps paused worked time when a time-log edit saves the same clocks", async () => {
    vi.useFakeTimers();
    const t0 = Date.UTC(2026, 0, 1, 9, 0, 30);
    vi.setSystemTime(t0);
    await useApp.getState().startSession(TASK_ID);
    vi.setSystemTime(t0 + 10 * MIN);
    await useApp.getState().pauseSession();
    vi.setSystemTime(t0 + 30 * MIN);
    await useApp.getState().resumeSession();
    vi.setSystemTime(t0 + 40 * MIN);
    await useApp.getState().finishSession();
    const logged = await useApp.getState().confirmSession();
    expect(logged?.durationSeconds).toBe(20 * 60);

    const minuteStart = Math.floor(logged!.startedAt / 60_000) * 60_000;
    const minuteEnd = Math.floor(logged!.endedAt! / 60_000) * 60_000;
    const updated = await useApp.getState().updateManualSession(logged!.id, {
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      startedAt: minuteStart,
      endedAt: minuteEnd,
      billable: false,
      description: "same clocks",
    });

    expect(updated?.startedAt).toBe(logged!.startedAt);
    expect(updated?.endedAt).toBe(logged!.endedAt);
    expect(updated?.durationSeconds).toBe(20 * 60);
  });

  it("keeps separate timer notes when a report edit saves the joined description unchanged", async () => {
    const startedAt = Date.UTC(2026, 0, 1, 9, 0, 0);
    const created = await useApp.getState().addManualSession({
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      startedAt,
      endedAt: startedAt + 1_800_000,
      billable: true,
      description: "first note",
    });
    useApp.setState({
      sessions: useApp.getState().sessions.map((session) =>
        session.id === created!.id
          ? {
              ...session,
              notes: [
                { id: "n1", timestamp: 0, text: "first note" },
                { id: "n2", timestamp: 120, text: "second note" },
              ],
            }
          : session
      ),
    });

    const updated = await useApp.getState().updateManualSession(created!.id, {
      projectId: PROJECT_ID,
      taskId: TASK_ID,
      startedAt,
      endedAt: startedAt + 1_800_000,
      billable: true,
      description: "first note; second note",
    });

    expect(updated?.notes).toEqual([
      { id: "n1", timestamp: 0, text: "first note" },
      { id: "n2", timestamp: 120, text: "second note" },
    ]);
  });

  it("saves a typed timer note when the pet confirms the session", async () => {
    await useApp.getState().startSession(TASK_ID);
    writeSessionNoteDraft("called the client");
    await useApp.getState().finishSession();
    const logged = await useApp.getState().confirmSession();
    expect(logged?.notes?.map((note) => note.text)).toEqual(["called the client"]);
    clearSessionNoteDraft();
  });

  it("keeps a note typed before the server replaces the session id", async () => {
    const release = holdWrites();
    const starting = useApp.getState().startSession(TASK_ID);
    await tick();
    writeSessionNoteDraft("called the client");
    release();
    await starting;
    expect(active().id).toBe(REMOTE_ID);
    await useApp.getState().finishSession();
    const logged = await useApp.getState().confirmSession();
    expect(logged?.notes?.map((note) => note.text)).toEqual(["called the client"]);
    clearSessionNoteDraft();
  });

  it("keeps a typed note when the companion confirms the timer", async () => {
    await useApp.getState().startSession(TASK_ID);
    writeSessionNoteDraft("called the client");
    const running = active();
    remoteSessions = [
      {
        ...running,
        state: "confirmed",
        paused: true,
        endedAt: running.startedAt + 60_000,
        durationSeconds: 60,
        updatedAt: Date.now() + 1_000,
      },
    ];

    await useApp.getState().loadSessions();

    const closed = useApp.getState().sessions.find((session) => session.id === running.id);
    expect(useApp.getState().activeSessionId).toBeNull();
    expect(closed?.notes?.map((note) => note.text)).toEqual(["called the client"]);
    expect(readSessionNoteDraft()).toBe("");
  });

  it("keeps a saved note that has not reached the server when the companion confirms", async () => {
    await useApp.getState().startSession(TASK_ID);
    const running = active();
    useApp.setState({
      sessions: useApp.getState().sessions.map((session) =>
        session.id === running.id
          ? {
              ...session,
              notes: [{ id: "n1", timestamp: 12, text: "called the client" }],
              unacked: true,
              updatedAt: Date.now(),
            }
          : session
      ),
    });
    remoteSessions = [
      {
        ...running,
        notes: [],
        state: "confirmed",
        paused: true,
        endedAt: running.startedAt + 60_000,
        durationSeconds: 60,
        updatedAt: Date.now() + 1_000,
      },
    ];

    await useApp.getState().loadSessions();

    const closed = useApp.getState().sessions.find((session) => session.id === running.id);
    expect(closed?.notes?.map((note) => note.text)).toEqual(["called the client"]);
  });

  it("keeps a deleted note gone when the companion confirms before the delete reaches the server", async () => {
    await useApp.getState().startSession(TASK_ID);
    const running = active();
    useApp.setState({
      sessions: useApp.getState().sessions.map((session) =>
        session.id === running.id
          ? {
              ...session,
              notes: [
                { id: "n1", timestamp: 12, text: "called the client" },
                { id: "n2", timestamp: 40, text: "wrong number" },
              ],
            }
          : session
      ),
    });
    apiNetworkDown = true;
    await useApp.getState().deleteSessionNote("n2");
    apiNetworkDown = false;
    queued.length = 0;

    const local = useApp.getState().sessions.find((session) => session.id === running.id);
    expect(local?.notes?.map((note) => note.text)).toEqual(["called the client"]);
    expect(local?.deletedNoteIds).toEqual(["n2"]);

    remoteSessions = [
      {
        ...running,
        notes: [
          { id: "n1", timestamp: 12, text: "called the client" },
          { id: "n2", timestamp: 40, text: "wrong number" },
        ],
        state: "confirmed",
        paused: true,
        endedAt: running.startedAt + 60_000,
        durationSeconds: 60,
        updatedAt: Date.now() + 1_000,
      },
    ];

    await useApp.getState().loadSessions();

    const closed = useApp.getState().sessions.find((session) => session.id === running.id);
    expect(closed?.notes?.map((note) => note.text)).toEqual(["called the client"]);
    expect(
      apiCalls.some(
        (call) =>
          call.method === "update" &&
          call.payload != null &&
          typeof call.payload === "object" &&
          "deletedNoteIds" in call.payload
      )
    ).toBe(false);
  });

  it("keeps a companion note when a different note was deleted before the close reached this device", async () => {
    await useApp.getState().startSession(TASK_ID);
    const running = active();
    useApp.setState({
      sessions: useApp.getState().sessions.map((session) =>
        session.id === running.id
          ? {
              ...session,
              notes: [{ id: "n1", timestamp: 12, text: "called the client" }],
              deletedNoteIds: ["n2"],
              unacked: true,
              updatedAt: Date.now(),
            }
          : session
      ),
    });
    remoteSessions = [
      {
        ...running,
        notes: [
          { id: "n1", timestamp: 12, text: "called the client" },
          { id: "n3", timestamp: 55, text: "companion note" },
        ],
        state: "confirmed",
        paused: true,
        endedAt: running.startedAt + 60_000,
        durationSeconds: 60,
        updatedAt: Date.now() + 1_000,
      },
    ];

    await useApp.getState().loadSessions();

    const closed = useApp.getState().sessions.find((session) => session.id === running.id);
    expect(closed?.notes?.map((note) => note.text)).toEqual(["called the client", "companion note"]);
  });

  it("does not copy a typed note onto the next timer", async () => {
    await useApp.getState().startSession(TASK_ID);
    writeSessionNoteDraft("called the client");
    await useApp.getState().discardSession();
    await useApp.getState().startSession(TASK_ID);
    await useApp.getState().finishSession();
    const logged = await useApp.getState().confirmSession();
    expect(logged?.notes ?? []).toEqual([]);
    clearSessionNoteDraft();
  });
});

describe("idle recovery stays in charge of discard and drafts", () => {
  it("does not save a timer as a draft while a gap is unresolved", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().pauseSessionForIdle(300);

    expect(await useApp.getState().saveSessionAsDraft()).toBe(false);

    expect(active().state).toBe("paused");
    expect(active().pendingIdleRecovery?.status).toBe("pending");
    expect(useApp.getState().pendingIdleRecoverySessionId).toBeTruthy();
    expect(useApp.getState().activeSessionId).toBeTruthy();
  });

  it("clears the idle prompt when the paused timer is discarded", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().pauseSessionForIdle(300);
    expect(useApp.getState().pendingIdleRecoverySessionId).toBeTruthy();

    await useApp.getState().discardSession();

    expect(useApp.getState().sessions).toHaveLength(0);
    expect(useApp.getState().activeSessionId).toBeNull();
    expect(useApp.getState().pendingIdleRecoverySessionId).toBeNull();
  });

  it("keeps an idle draft when the server refuses to store it", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    await useApp.getState().pauseSessionForIdle(300);
    useApp.getState().markIdleReturn(300);
    await settleWrites("sessions");
    apiRefusesSessionCreates = true;
    const summary = await useApp.getState().resolveIdleRecovery("save_as_draft");
    await settleWrites("sessions");
    expect(summary).toBeTruthy();
    expect(useApp.getState().pendingIdleRecoverySessionId).toBeNull();
    expect(useApp.getState().sessions.some((session) => session.source === "idle_recovery" && session.state === "draft")).toBe(true);
    expect(useApp.getState().error).toContain("refused");
  });

  it("keeps a billable timer's idle gap billable when it is saved as a draft", async () => {
    await useApp.getState().startSession(TASK_ID);
    await settleWrites("sessions");
    expect(active().billable).toBe(true);
    await useApp.getState().pauseSessionForIdle(300);
    useApp.getState().markIdleReturn(300);
    await settleWrites("sessions");
    await useApp.getState().resolveIdleRecovery("save_as_draft");
    await settleWrites("sessions");
    const draft = useApp.getState().sessions.find((session) => session.source === "idle_recovery");
    expect(draft?.billable).toBe(true);
    expect(draft?.projectId).toBe(PROJECT_ID);
  });
});

describe("completed projects archive the next day", () => {
  it("stamps completedAt when a project is marked completed", async () => {
    await useApp.getState().updateProject(PROJECT_ID, { status: "completed" });
    const project = useApp.getState().projects.find((row) => row.id === PROJECT_ID);
    expect(project?.status).toBe("completed");
    expect(project?.completedAt).toBeGreaterThan(0);

    await useApp.getState().updateProject(PROJECT_ID, { status: "active" });
    expect(useApp.getState().projects.find((row) => row.id === PROJECT_ID)?.completedAt).toBeUndefined();
  });

  it("clears completedAt when a completed project is restored", async () => {
    const completedAt = Date.now() - 60_000;
    useApp.setState({
      projects: [
        {
          id: REMOTE_ID,
          name: "Acme",
          billable: true,
          status: "archived",
          archived: true,
          archivedAt: Date.now(),
          completedAt,
        } as never,
      ],
    });

    await useApp.getState().restoreProject(REMOTE_ID);

    expect(useApp.getState().projects[0]).toEqual(
      expect.objectContaining({ id: REMOTE_ID, status: "active", archived: false })
    );
    expect(useApp.getState().projects[0].completedAt).toBeUndefined();
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "projects.update",
        id: REMOTE_ID,
        payload: expect.objectContaining({ status: "active", completedAt: null }),
      })
    );
  });

  it("archives a project completed yesterday, including older rows with no completedAt", async () => {
    const yesterday = Date.now() - 26 * 60 * 60 * 1000;
    useApp.setState({
      lastDailyArchiveDate: undefined,
      projects: [
        {
          id: PROJECT_ID,
          name: "Acme",
          billable: true,
          status: "completed",
          updatedAt: yesterday,
        } as never,
      ],
    });

    await useApp.getState().performDailyArchive();

    expect(useApp.getState().projects[0]).toEqual(
      expect.objectContaining({ id: PROJECT_ID, archived: true, status: "archived" })
    );
  });

  it("archives a task finished yesterday, including older rows with no completedAt", async () => {
    const yesterday = Date.now() - 26 * 60 * 60 * 1000;
    useApp.setState({
      lastDailyArchiveDate: undefined,
      tasks: [
        {
          id: TASK_ID,
          title: "Write the report",
          projectId: PROJECT_ID,
          status: "done",
          updatedAt: yesterday,
          createdAt: yesterday,
        } as never,
      ],
    });

    await useApp.getState().performDailyArchive();

    expect(useApp.getState().tasks[0]).toEqual(
      expect.objectContaining({ id: TASK_ID, archived: true })
    );
  });

  it("keeps finished work on the board and reports a refused archive", async () => {
    const yesterday = Date.now() - 26 * 60 * 60 * 1000;
    useApp.setState({
      lastDailyArchiveDate: undefined,
      error: null,
      tasks: [
        {
          id: REMOTE_ID,
          title: "Write the report",
          projectId: PROJECT_ID,
          status: "done",
          updatedAt: yesterday,
          createdAt: yesterday,
        } as never,
      ],
    });
    apiRefusesUpdates = true;

    await useApp.getState().performDailyArchive();

    expect(useApp.getState().tasks[0].archived).toBeFalsy();
    expect(useApp.getState().tasks[0].status).toBe("done");
    expect(useApp.getState().lastDailyArchiveDate).toBeUndefined();
    expect(useApp.getState().error).toContain("archive");
  });
});

describe("idle finish does not bank an unclassified draft", () => {
  it("parks the draft instead of confirming hours with no task", async () => {
    await useApp.getState().startDraftSession(PROJECT_ID);
    await useApp.getState().pauseSessionForIdle(300);
    const summary = await useApp.getState().resolveIdleRecovery("finish_at_idle");

    const parked = useApp.getState().sessions[0];
    expect(summary).toContain("draft");
    expect(parked.state).toBe("draft");
    expect(parked.isDraft).toBe(true);
    expect(parked.endedAt).toBeGreaterThan(0);
    expect(useApp.getState().activeSessionId).toBeNull();
  });
});

describe("rehydrate repairs cached timers", () => {
  it("drops a leftover pause stamp on a running timer", async () => {
    const startedAt = Date.now() - 60_000;
    localStorage.setItem(
      "flowmate-supabase-session-store",
      JSON.stringify({
        state: {
          sessions: [
            {
              id: REMOTE_ID,
              taskId: TASK_ID,
              projectId: PROJECT_ID,
              billable: true,
              startedAt,
              durationSeconds: 0,
              paused: false,
              state: "running",
              isDraft: false,
              notes: [],
              frozenAt: startedAt + 10_000,
              updatedAt: startedAt,
            },
          ],
          activeSessionId: REMOTE_ID,
        },
        version: 0,
      })
    );

    await useApp.persist.rehydrate();

    const restored = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(restored?.state).toBe("running");
    expect(restored?.frozenAt).toBeUndefined();
    expect(restored?.unacked).toBe(true);
  });

  it("marks a stale running timer paused so the next load can save it", async () => {
    const startedAt = Date.now() - 5 * 60 * 60 * 1000;
    localStorage.setItem(
      "flowmate-supabase-session-store",
      JSON.stringify({
        state: {
          sessions: [
            {
              id: REMOTE_ID,
              taskId: TASK_ID,
              projectId: PROJECT_ID,
              billable: true,
              startedAt,
              durationSeconds: 0,
              paused: false,
              state: "running",
              isDraft: false,
              notes: [],
              updatedAt: startedAt,
            },
          ],
          activeSessionId: REMOTE_ID,
        },
        version: 0,
      })
    );

    await useApp.persist.rehydrate();

    const restored = useApp.getState().sessions.find((session) => session.id === REMOTE_ID);
    expect(restored?.state).toBe("paused");
    expect(restored?.paused).toBe(true);
    expect(restored?.unacked).toBe(true);
  });

  it("restores the estimate alarm on a paused timer that already rang", async () => {
    const startedAt = Date.now() - 25 * 60_000;
    localStorage.setItem(
      "flowmate-supabase-session-store",
      JSON.stringify({
        state: {
          sessions: [
            {
              id: REMOTE_ID,
              taskId: TASK_ID,
              projectId: PROJECT_ID,
              billable: true,
              startedAt,
              durationSeconds: 25 * 60,
              paused: true,
              state: "paused",
              isDraft: false,
              notes: [],
              estimateMinutes: 25,
              completionAckMinutes: 25,
              frozenAt: startedAt + 25 * 60_000,
              updatedAt: startedAt,
            },
          ],
          activeSessionId: REMOTE_ID,
        },
        version: 0,
      })
    );

    await useApp.persist.rehydrate();

    expect(useApp.getState().completionAlarmSessionId).toBe(REMOTE_ID);
  });
});

describe("clearing optional project and client fields", () => {
  it("sends null so a cleared project description does not come back", async () => {
    const remoteProject = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
    useApp.setState({
      projects: [{ id: remoteProject, name: "Acme", billable: true, description: "Keep me" } as never],
    });
    await useApp.getState().updateProject(remoteProject, { description: null });
    expect(useApp.getState().projects.find((project) => project.id === remoteProject)?.description).toBeUndefined();
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "projects.update",
        id: remoteProject,
        payload: expect.objectContaining({ description: null }),
      })
    );
  });

  it("sends null so a cleared client company does not come back", async () => {
    const remoteClient = "bbbbbbbb-cccc-dddd-eeee-ffffffffffff";
    useApp.setState({
      clients: [{ id: remoteClient, name: "Acme", hourlyRate: 100, company: "Acme LLC" } as never],
    });
    await useApp.getState().updateClient(remoteClient, { company: null, email: null, phone: null, notes: null });
    const client = useApp.getState().clients.find((row) => row.id === remoteClient);
    expect(client?.company).toBeNull();
    expect(client?.email).toBeNull();
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "clients.update",
        id: remoteClient,
        payload: expect.objectContaining({ company: null, email: null, phone: null, notes: null }),
      })
    );
  });

  it("sends null so a cleared project client does not come back", async () => {
    const remoteProject = "cccccccc-dddd-eeee-ffff-000000000000";
    useApp.setState({
      projects: [{ id: remoteProject, name: "Acme", billable: true, clientId: "client-1" } as never],
    });
    await useApp.getState().updateProject(remoteProject, { clientId: null });
    expect(useApp.getState().projects.find((project) => project.id === remoteProject)?.clientId).toBeUndefined();
    expect(apiCalls).toContainEqual(
      expect.objectContaining({
        method: "projects.update",
        id: remoteProject,
        payload: expect.objectContaining({ clientId: null }),
      })
    );
  });
});

describe("creating a report share", () => {
  const input = {
    name: "Client report",
    filters: { projectId: null, clientId: null, tag: null, billable: "all" as const },
    options: {
      showEarnings: true,
      showTaskTitles: true,
      showNotes: true,
      allowExport: true,
      defaultPeriodMode: "month" as const,
    },
    timezone: "UTC",
  };

  it("creates the link once queued edits have reached the server", async () => {
    const created = await useApp.getState().createReportShare(input);
    expect(created.token).toBe("share-token");
    expect(apiCalls).toContainEqual(expect.objectContaining({ method: "reportShares.create" }));
  });

  it("refuses to create a link while edits are still queued", async () => {
    queued.push({ entity: "sessions", action: "update", entityId: REMOTE_ID, payload: {} });
    await expect(useApp.getState().createReportShare(input)).rejects.toThrow(
      /have not reached the server/
    );
    expect(apiCalls).not.toContainEqual(expect.objectContaining({ method: "reportShares.create" }));
  });

  it("refuses to create a link while a write is parked as a dead letter", async () => {
    deadLetters.push({ entityId: REMOTE_ID });
    await expect(useApp.getState().createReportShare(input)).rejects.toThrow(
      /have not reached the server/
    );
    expect(apiCalls).not.toContainEqual(expect.objectContaining({ method: "reportShares.create" }));
  });
});

describe("replacing a report share link", () => {
  it("rotates the token once queued edits have reached the server", async () => {
    const rotated = await useApp.getState().rotateReportShareToken("share-1");
    expect(rotated.token).toBe("rotated-token");
    expect(apiCalls).toContainEqual(expect.objectContaining({ method: "reportShares.rotateToken", id: "share-1" }));
  });

  it("refuses to replace a link while edits are still queued", async () => {
    queued.push({ entity: "sessions", action: "update", entityId: REMOTE_ID, payload: {} });
    await expect(useApp.getState().rotateReportShareToken("share-1")).rejects.toThrow(
      /have not reached the server/
    );
    expect(apiCalls).not.toContainEqual(expect.objectContaining({ method: "reportShares.rotateToken" }));
  });

  it("refuses to replace a link while a write is parked as a dead letter", async () => {
    deadLetters.push({ entityId: REMOTE_ID });
    await expect(useApp.getState().rotateReportShareToken("share-1")).rejects.toThrow(
      /have not reached the server/
    );
    expect(apiCalls).not.toContainEqual(expect.objectContaining({ method: "reportShares.rotateToken" }));
  });
});

describe("loading report shares", () => {
  it("marks a failed share list so an empty manage tab is not read as no links", async () => {
    apiRefusesShareList = true;
    useApp.setState({ reportShares: [], reportSharesLoaded: false, reportSharesLoadFailed: false });
    await expect(useApp.getState().loadReportShares()).rejects.toThrow(/shares unavailable/);
    expect(useApp.getState().reportSharesLoaded).toBe(true);
    expect(useApp.getState().reportSharesLoadFailed).toBe(true);
    expect(useApp.getState().reportShares).toEqual([]);
  });

  it("clears the failed flag after a later share list succeeds", async () => {
    useApp.setState({ reportSharesLoaded: true, reportSharesLoadFailed: true });
    await useApp.getState().loadReportShares();
    expect(useApp.getState().reportSharesLoadFailed).toBe(false);
    expect(useApp.getState().reportShares).toEqual([]);
  });
});
