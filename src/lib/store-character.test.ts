/**
 * Store-level integration tests for Game Mode (M1):
 * - Opt-in isolation when `preferences.gameModeEnabled` is false
 * - Task completion reward hook + idempotency across done -> todo -> done
 * - Server `{ applied: false }` reconciliation
 * - Confirmed & manual session reward hooks
 * - Shop purchase and custom reward optimistic updates + server-error rollback
 * - Sign-out `clearAll()` reset
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDefaultCharacterProfile } from "./rpg";
import { applyFit, fitLook } from "./rpg/capsule";
import type { CharacterProfile, CustomReward } from "./rpg/types";
import type { Project, Session, Task } from "./types";

const {
  characterGet,
  characterUpdateProfile,
  characterAward,
  characterPurchase,
  characterCreateReward,
  characterUpdateReward,
  characterRedeemReward,
  tasksUpdate,
  tasksList,
  projectsList,
  clientsList,
  sessionsList,
  sessionsCreate,
  sessionsUpdate,
  profileGet,
  profileUpsert,
  memoryStorage,
} = vi.hoisted(() => {
  const map = new Map<string, string>();
  const memoryStorage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    get length() {
      return map.size;
    },
  };

  Object.defineProperty(globalThis, "localStorage", {
    value: memoryStorage,
    writable: true,
    configurable: true,
  });

  return {
    characterGet: vi.fn(),
    characterUpdateProfile: vi.fn(),
    characterAward: vi.fn(),
    characterPurchase: vi.fn(),
    characterCreateReward: vi.fn(),
    characterUpdateReward: vi.fn(),
    characterRedeemReward: vi.fn(),
    tasksUpdate: vi.fn(),
    tasksList: vi.fn(),
    projectsList: vi.fn(),
    clientsList: vi.fn(),
    sessionsList: vi.fn(),
    sessionsCreate: vi.fn(),
    sessionsUpdate: vi.fn(),
    profileGet: vi.fn(),
    profileUpsert: vi.fn(),
    memoryStorage,
  };
});

vi.mock("./supabase", () => ({
  api: {
    clients: { list: (...a: unknown[]) => clientsList(...a) },
    projects: { list: (...a: unknown[]) => projectsList(...a) },
    tasks: {
      list: (...a: unknown[]) => tasksList(...a),
      update: (...a: unknown[]) => tasksUpdate(...a),
    },
    sessions: {
      list: (...a: unknown[]) => sessionsList(...a),
      create: (...a: unknown[]) => sessionsCreate(...a),
      update: (...a: unknown[]) => sessionsUpdate(...a),
    },
    profile: {
      get: (...a: unknown[]) => profileGet(...a),
      upsert: (...a: unknown[]) => profileUpsert(...a),
    },
    character: {
      get: (...a: unknown[]) => characterGet(...a),
      updateProfile: (...a: unknown[]) => characterUpdateProfile(...a),
      award: (...a: unknown[]) => characterAward(...a),
      purchase: (...a: unknown[]) => characterPurchase(...a),
      createReward: (...a: unknown[]) => characterCreateReward(...a),
      updateReward: (...a: unknown[]) => characterUpdateReward(...a),
      redeemReward: (...a: unknown[]) => characterRedeemReward(...a),
    },
  },
}));

vi.mock("./desktop", () => ({
  isOnline: () => true,
  onConnectionChange: () => () => undefined,
}));

vi.mock("./sync-engine", () => ({
  getSyncEngine: () => ({
    flush: async () => undefined,
    resolveId: (_entity: string, id: string) => id,
    hasPending: () => false,
    getPendingDeletes: () => new Set<string>(),
    getPendingUpdates: () => new Map<string, Record<string, unknown>>(),
    hasPendingCreate: () => false,
    enqueue: () => undefined,
    beginDirectWrite: () => undefined,
    finishDirectWrite: () => undefined,
    subscribeIdRemaps: () => () => undefined,
    subscribeSyncSuccess: () => () => undefined,
  }),
}));

import { DEFAULT_PREFERENCES, useApp } from "./store-supabase";

const TASK_UUID = "11111111-1111-4111-8111-111111111111";
const PROJECT_UUID = "22222222-2222-4222-8222-222222222222";
const SESSION_UUID = "33333333-3333-4333-8333-333333333333";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: TASK_UUID,
    projectId: PROJECT_UUID,
    title: "Ship RPG M1",
    urgency: "high",
    status: "todo",
    createdAt: 1_700_000_000_000,
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: PROJECT_UUID,
    name: "Kettles",
    color: "#33B8B2",
    billable: false,
    ...overrides,
  };
}

function makeFinishingSession(overrides: Partial<Session> = {}): Session {
  return {
    id: SESSION_UUID,
    taskId: TASK_UUID,
    projectId: PROJECT_UUID,
    billable: false,
    startedAt: 1_700_000_000_000,
    durationSeconds: 30 * 60, // 30 minutes -> 2 blocks
    paused: true,
    state: "finishing",
    ...overrides,
  };
}

async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
}

describe("useApp Game Mode character slice", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    memoryStorage.clear();
    useApp.getState().clearAll();

    clientsList.mockResolvedValue({ clients: [] });
    projectsList.mockResolvedValue({ projects: [makeProject()] });
    tasksList.mockResolvedValue({ tasks: [makeTask()] });
    sessionsList.mockResolvedValue({ sessions: [] });
    profileGet.mockResolvedValue(null);
    profileUpsert.mockResolvedValue({ userId: "u-1", onboardingCompleted: true });

    const baseProfile = createDefaultCharacterProfile("Amulya");
    characterGet.mockResolvedValue({
      profile: baseProfile,
      ledger: [],
      customRewards: [],
      awardedKeys: [],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("saves dyes with the outfit, rolls back rejected edits and blocks unowned clothing", async () => {
    const profile = createDefaultCharacterProfile("Amulya");
    useApp.setState({ character: profile, characterLoaded: true });
    const outfit = fitLook(profile, "Men");
    outfit.colors.top = "Pine";
    const look = applyFit(profile, "Men", outfit);
    const saved = { ...profile, ...look };
    characterUpdateProfile.mockResolvedValueOnce({ profile: saved });
    expect(await useApp.getState().updateCharacterCustomization(look)).toEqual(saved);
    expect(characterUpdateProfile).toHaveBeenCalledWith(look);
    characterUpdateProfile.mockRejectedValueOnce(new Error("Refused"));
    expect(await useApp.getState().updateCharacterCustomization({ appearance: { style: null } })).toBeNull();
    expect(useApp.getState().character).toEqual(saved);
    expect(await useApp.getState().updateCharacterCustomization({ equipped: { headwear: "head_cap" } })).toBeNull();
    expect(characterUpdateProfile).toHaveBeenCalledTimes(2);
  });

  it("stays completely idle and makes zero character API calls when gameModeEnabled is false", async () => {
    const task = makeTask();
    const project = makeProject();
    const session = makeFinishingSession();

    tasksUpdate.mockResolvedValue({ ...task, status: "done", completedAt: Date.now() });
    sessionsUpdate.mockResolvedValue({ ...session, state: "confirmed" });
    sessionsCreate.mockResolvedValue({
      id: "44444444-4444-4444-8444-444444444444",
      taskId: task.id,
      projectId: project.id,
      billable: false,
      startedAt: 1_700_000_000_000,
      endedAt: 1_700_003_600_000,
      durationSeconds: 3600,
      paused: true,
      state: "confirmed",
    });

    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: false },
      projects: [project],
      tasks: [task],
      sessions: [session],
      activeSessionId: session.id,
    });

    await useApp.getState().loadAll();
    await useApp.getState().setTaskStatus(task.id, "done");
    await useApp.getState().confirmSession();
    await useApp.getState().addManualSession({
      projectId: project.id,
      taskId: task.id,
      startedAt: 1_700_000_000_000,
      endedAt: 1_700_003_600_000,
    });
    await flushMicrotasks();

    expect(characterGet).not.toHaveBeenCalled();
    expect(characterAward).not.toHaveBeenCalled();
    expect(useApp.getState().character).toBeNull();
    expect(useApp.getState().lastRewardEvent).toBeNull();
  });

  it("keeps a local award when the source task is still waiting for a server id", async () => {
    const localTask = makeTask({ id: "localtask1", status: "done" });
    const localProfile = { ...createDefaultCharacterProfile("Amulya"), totalXp: 40, gold: 22 };
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      tasks: [localTask],
      character: localProfile,
      characterAwardedKeys: ["task:localtask1"],
      characterLedger: [
        {
          id: "local_waiting",
          idempotencyKey: "task:localtask1",
          eventType: "task_complete",
          sourceId: localTask.id,
          xpDelta: 40,
          goldDelta: 22,
          createdAt: Date.now(),
        },
      ],
      characterLoaded: true,
    });

    await useApp.getState().loadCharacter();

    expect(characterAward).not.toHaveBeenCalled();
    expect(useApp.getState().character?.totalXp).toBe(40);
    expect(useApp.getState().character?.gold).toBe(22);
  });

  it("retries a local award once the source task has a server id", async () => {
    const task = makeTask({ status: "done" });
    const localProfile = { ...createDefaultCharacterProfile("Amulya"), totalXp: 40, gold: 22 };
    const serverProfile = { ...createDefaultCharacterProfile("Amulya"), totalXp: 40, gold: 22 };
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      tasks: [task],
      character: localProfile,
      characterAwardedKeys: [`task:${task.id}`],
      characterLedger: [
        {
          id: "local_retry",
          idempotencyKey: `task:${task.id}`,
          eventType: "task_complete",
          sourceId: task.id,
          xpDelta: 40,
          goldDelta: 22,
          createdAt: Date.now(),
        },
      ],
      characterLoaded: true,
    });
    characterAward.mockResolvedValue({
      applied: true,
      profile: serverProfile,
      entry: {
        id: "srv-retry",
        idempotencyKey: `task:${task.id}`,
        eventType: "task_complete",
        xpDelta: 40,
        goldDelta: 22,
        createdAt: Date.now(),
      },
    });

    await useApp.getState().loadCharacter();

    expect(characterAward).toHaveBeenCalledTimes(1);
    expect(useApp.getState().character).toEqual(serverProfile);
  });

  it("retries a local award on the day the task was completed", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 12, 0, 0));
    const completedAt = new Date(2026, 11, 22, 18, 0, 0).getTime();
    const task = makeTask({ status: "done", completedAt });
    const localProfile = { ...createDefaultCharacterProfile("Amulya"), totalXp: 40, gold: 22 };
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      tasks: [task],
      character: localProfile,
      characterAwardedKeys: [`task:${task.id}`],
      characterLedger: [
        {
          id: "local_award",
          idempotencyKey: `task:${task.id}`,
          eventType: "task_complete",
          sourceId: task.id,
          xpDelta: 40,
          goldDelta: 22,
          createdAt: completedAt,
          metadata: { activeDate: "2026-12-22" },
        },
      ],
      characterLoaded: true,
    });
    characterAward.mockResolvedValue({
      applied: true,
      profile: localProfile,
      entry: {
        id: "srv-retry-day",
        idempotencyKey: `task:${task.id}`,
        eventType: "task_complete",
        xpDelta: 40,
        goldDelta: 22,
        createdAt: Date.now(),
      },
    });

    await useApp.getState().loadCharacter();

    expect(characterAward).toHaveBeenCalledWith(
      expect.objectContaining({ activeDate: "2026-12-22" })
    );
    expect(useApp.getState().characterLedger.some((entry) => entry.id === "local_award")).toBe(false);
  });

  it("retries a session award on the day it was confirmed, not the day it ended", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 12, 0, 0));
    const endedAt = new Date(2026, 11, 22, 23, 30, 0).getTime();
    const confirmedAt = new Date(2026, 11, 23, 0, 15, 0).getTime();
    const session = makeFinishingSession({
      state: "confirmed",
      endedAt,
      updatedAt: confirmedAt,
      durationSeconds: 3600,
    });
    const localProfile = { ...createDefaultCharacterProfile("Amulya"), totalXp: 24, gold: 12 };
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      sessions: [session],
      character: localProfile,
      characterAwardedKeys: [`session:${session.id}`],
      characterLedger: [
        {
          id: "local_session_award",
          idempotencyKey: `session:${session.id}`,
          eventType: "session_confirm",
          sourceId: session.id,
          xpDelta: 24,
          goldDelta: 12,
          createdAt: confirmedAt,
          metadata: { activeDate: "2026-12-23" },
        },
      ],
      characterLoaded: true,
    });
    characterAward.mockResolvedValue({
      applied: true,
      profile: localProfile,
      entry: {
        id: "srv-session-retry",
        idempotencyKey: `session:${session.id}`,
        eventType: "session_confirm",
        xpDelta: 24,
        goldDelta: 12,
        createdAt: Date.now(),
      },
    });

    await useApp.getState().loadCharacter();

    expect(characterAward).toHaveBeenCalledWith(
      expect.objectContaining({ activeDate: "2026-12-23" })
    );
  });

  it("keeps an unsynced local ledger row while the source task has no server id", async () => {
    const localTask = makeTask({ id: "localtask1", status: "done", completedAt: Date.now() });
    const localProfile = { ...createDefaultCharacterProfile("Amulya"), totalXp: 40, gold: 22 };
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      tasks: [localTask],
      character: localProfile,
      characterAwardedKeys: ["task:localtask1"],
      characterLedger: [
        {
          id: "local_pending",
          idempotencyKey: "task:localtask1",
          eventType: "task_complete",
          sourceId: localTask.id,
          xpDelta: 40,
          goldDelta: 22,
          createdAt: Date.now(),
        },
      ],
      characterLoaded: true,
    });

    await useApp.getState().loadCharacter();

    expect(useApp.getState().characterLedger.map((entry) => entry.id)).toContain("local_pending");
  });

  it("does not retry an older award just because the bootstrap ledger stopped at 100", async () => {
    const task = makeTask({ status: "done" });
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      tasks: [task],
      character: createDefaultCharacterProfile("Amulya"),
      characterAwardedKeys: [`task:${task.id}`, "task:older-award"],
      characterLedger: [
        {
          id: "srv-recent",
          idempotencyKey: `task:${task.id}`,
          eventType: "task_complete",
          sourceId: task.id,
          xpDelta: 40,
          goldDelta: 22,
          createdAt: Date.now(),
        },
      ],
      characterLoaded: true,
    });
    characterGet.mockResolvedValue({
      profile: createDefaultCharacterProfile("Amulya"),
      ledger: [
        {
          id: "srv-recent",
          idempotencyKey: `task:${task.id}`,
          eventType: "task_complete",
          sourceId: task.id,
          xpDelta: 40,
          goldDelta: 22,
          createdAt: Date.now(),
        },
      ],
      customRewards: [],
      awardedKeys: [`task:${task.id}`],
    });

    await useApp.getState().loadCharacter();

    expect(characterAward).not.toHaveBeenCalled();
  });

  it("keeps a successful award retry when a later retry is still blocked", async () => {
    const task = makeTask({ status: "done" });
    const localSession = makeFinishingSession({
      id: "localsession1",
      state: "confirmed",
      endedAt: 1_700_001_800_000,
    });
    const staleLocal = { ...createDefaultCharacterProfile("Amulya"), totalXp: 10, gold: 5 };
    const afterTask = { ...staleLocal, totalXp: 50, gold: 27 };
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      tasks: [task],
      sessions: [localSession],
      character: staleLocal,
      characterAwardedKeys: [`task:${task.id}`, `session:${localSession.id}`],
      characterLedger: [
        {
          id: "local_task_partial",
          idempotencyKey: `task:${task.id}`,
          eventType: "task_complete",
          sourceId: task.id,
          xpDelta: 40,
          goldDelta: 22,
          createdAt: Date.now(),
        },
        {
          id: "local_session_partial",
          idempotencyKey: `session:${localSession.id}`,
          eventType: "session_confirm",
          sourceId: localSession.id,
          xpDelta: 10,
          goldDelta: 5,
          createdAt: Date.now(),
        },
      ],
      characterLoaded: true,
    });
    characterGet.mockResolvedValue({
      profile: staleLocal,
      ledger: [],
      customRewards: [],
      awardedKeys: [],
    });
    characterAward.mockResolvedValue({
      applied: true,
      profile: afterTask,
      entry: {
        id: "srv-task-partial",
        idempotencyKey: `task:${task.id}`,
        eventType: "task_complete",
        xpDelta: 40,
        goldDelta: 22,
        createdAt: Date.now(),
      },
    });

    await useApp.getState().loadCharacter();

    expect(characterAward).toHaveBeenCalledTimes(1);
    expect(useApp.getState().character?.totalXp).toBe(50);
    expect(useApp.getState().character?.gold).toBe(27);
  });

  it("keeps a custom reward whose create is still on the wire", async () => {
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      character: createDefaultCharacterProfile("Amulya"),
      customRewards: [],
      characterLoaded: true,
    });
    let releaseCreate!: (value: unknown) => void;
    characterCreateReward.mockReturnValueOnce(
      new Promise((resolve) => {
        releaseCreate = resolve;
      })
    );
    const creating = useApp.getState().addCustomReward({ title: "Coffee walk", costGold: 20 });
    await flushMicrotasks();
    expect(useApp.getState().customRewards).toHaveLength(1);

    await useApp.getState().loadCharacter();
    expect(useApp.getState().customRewards.map((reward) => reward.title)).toEqual(["Coffee walk"]);

    releaseCreate({
      reward: {
        id: "77777777-7777-4777-8777-777777777777",
        title: "Coffee walk",
        costGold: 20,
        icon: "Gift",
        redeemCount: 0,
        archived: false,
        createdAt: Date.now(),
      },
    });
    await creating;
    expect(useApp.getState().customRewards.map((reward) => reward.id)).toEqual([
      "77777777-7777-4777-8777-777777777777",
    ]);
  });

  it("keeps a wardrobe save that landed while the character read was in flight", async () => {
    const stale = { ...createDefaultCharacterProfile("Amulya"), displayName: "Old", updatedAt: 10 };
    const saved = { ...stale, displayName: "New", updatedAt: 20 };
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      character: stale,
      characterLoaded: true,
    });
    let releaseGet!: (value: unknown) => void;
    characterGet.mockReturnValueOnce(
      new Promise((resolve) => {
        releaseGet = resolve;
      })
    );
    characterUpdateProfile.mockResolvedValueOnce({ profile: saved });

    const loading = useApp.getState().loadCharacter();
    await useApp.getState().updateCharacterCustomization({ displayName: "New" });
    releaseGet({
      profile: stale,
      ledger: [],
      customRewards: [],
      awardedKeys: [],
    });
    await loading;

    expect(useApp.getState().character?.displayName).toBe("New");
  });

  it("loads the character profile when Game Mode is enabled", async () => {
    useApp.getState().setPreferences({ gameModeEnabled: true });
    await flushMicrotasks();

    expect(characterGet).toHaveBeenCalledTimes(1);
    expect(useApp.getState().characterLoaded).toBe(true);
    expect(useApp.getState().character?.displayName).toBe("Amulya");
  });

  it("awards XP & Gold once on task completion and prevents done -> todo -> done double-farming", async () => {
    const task = makeTask();
    tasksUpdate.mockImplementation(async (_id: string, patch: Partial<Task>) => ({
      ...task,
      ...patch,
    }));

    characterAward.mockImplementation(
      async (payload: { xpDelta: number; goldDelta: number; idempotencyKey: string }) => {
        const current = useApp.getState().character ?? createDefaultCharacterProfile("Amulya");
        return {
          applied: true,
          profile: current,
          entry: {
            id: "srv-entry-1",
            idempotencyKey: payload.idempotencyKey,
            eventType: "task_complete",
            xpDelta: payload.xpDelta,
            goldDelta: payload.goldDelta,
            createdAt: Date.now(),
          },
        };
      }
    );

    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      tasks: [task],
      character: createDefaultCharacterProfile("Amulya"),
      characterLoaded: true,
    });

    // First completion awards high-urgency task: 40 XP, 22 Gold
    await useApp.getState().setTaskStatus(task.id, "done");
    await flushMicrotasks();

    expect(characterAward).toHaveBeenCalledTimes(1);
    expect(useApp.getState().character?.totalXp).toBe(40);
    expect(useApp.getState().character?.gold).toBe(22);
    expect(useApp.getState().characterAwardedKeys).toContain(`task:${task.id}`);
    expect(useApp.getState().lastRewardEvent?.xpDelta).toBe(40);

    // Move back to todo and complete again — must NOT double-award
    await useApp.getState().setTaskStatus(task.id, "todo");
    await useApp.getState().setTaskStatus(task.id, "done");
    await flushMicrotasks();

    expect(characterAward).toHaveBeenCalledTimes(1);
    expect(useApp.getState().character?.totalXp).toBe(40);
    expect(useApp.getState().character?.gold).toBe(22);
  });

  it("reconciles cleanly when server reports applied: false (already rewarded on another device)", async () => {
    const task = makeTask();
    const serverProfile: CharacterProfile = {
      ...createDefaultCharacterProfile("Amulya"),
      totalXp: 120,
      gold: 88,
      lifetimeGold: 88,
    };

    tasksUpdate.mockResolvedValue({ ...task, status: "done", completedAt: Date.now() });
    characterAward.mockResolvedValue({
      applied: false,
      profile: serverProfile,
      entry: null,
    });

    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      tasks: [task],
      character: serverProfile,
      characterAwardedKeys: [], // Empty local cache simulates another device
      characterLoaded: true,
    });

    await useApp.getState().setTaskStatus(task.id, "done");
    await flushMicrotasks();

    expect(characterAward).toHaveBeenCalledTimes(1);
    expect(useApp.getState().character).toEqual(serverProfile);
    expect(useApp.getState().lastRewardEvent).toBeNull();
  });

  it("drops the local pending ledger row when a retry finds the award already banked", async () => {
    const task = makeTask({ status: "done", completedAt: Date.now() });
    const localProfile = { ...createDefaultCharacterProfile("Amulya"), totalXp: 40, gold: 22 };
    const serverProfile = { ...localProfile, totalXp: 40, gold: 22 };
    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      tasks: [task],
      character: localProfile,
      characterAwardedKeys: [`task:${task.id}`],
      characterLedger: [
        {
          id: "local_task_retry",
          idempotencyKey: `task:${task.id}`,
          eventType: "task_complete",
          sourceId: task.id,
          xpDelta: 40,
          goldDelta: 22,
          createdAt: Date.now(),
        },
      ],
      characterLoaded: true,
    });
    characterGet.mockResolvedValue({
      profile: serverProfile,
      ledger: [],
      customRewards: [],
      awardedKeys: [],
    });
    characterAward.mockResolvedValue({
      applied: false,
      profile: serverProfile,
      entry: null,
    });

    await useApp.getState().loadCharacter();

    expect(characterAward).toHaveBeenCalledTimes(1);
    expect(useApp.getState().characterLedger.some((entry) => entry.id.startsWith("local_"))).toBe(false);
    expect(useApp.getState().characterAwardedKeys).toContain(`task:${task.id}`);
  });

  it("never breaks task completion if character reward persistence fails", async () => {
    const task = makeTask();
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    tasksUpdate.mockResolvedValue({ ...task, status: "done", completedAt: Date.now() });
    characterAward.mockRejectedValue(new Error("Network down"));

    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      tasks: [task],
      character: createDefaultCharacterProfile("Amulya"),
      characterLoaded: true,
    });

    await expect(useApp.getState().setTaskStatus(task.id, "done")).resolves.toBeUndefined();
    await flushMicrotasks();

    expect(useApp.getState().tasks[0].status).toBe("done");
    expect(useApp.getState().character?.totalXp).toBe(40);
    consoleSpy.mockRestore();
  });

  it("awards a classified session finished from idle recovery", async () => {
    const project = makeProject();
    const task = makeTask({ status: "doing" });
    const idleStartedAt = Date.now() - 5 * 60_000;
    const liveSession = makeFinishingSession({
      state: "paused",
      paused: true,
      durationSeconds: 30 * 60,
      frozenAt: idleStartedAt,
      pendingIdleRecovery: {
        id: "idle-1",
        detectedAt: Date.now(),
        idleStartedAt,
        idleSeconds: 300,
        returnedAt: Date.now(),
        status: "pending",
      },
    });
    sessionsUpdate.mockResolvedValue({
      ...liveSession,
      state: "confirmed",
      paused: true,
      endedAt: idleStartedAt,
      isDraft: false,
    });
    characterAward.mockImplementation(async () => ({
      applied: true,
      profile: useApp.getState().character!,
      entry: null,
    }));

    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      projects: [project],
      tasks: [task],
      sessions: [liveSession],
      activeSessionId: liveSession.id,
      pendingIdleRecoverySessionId: liveSession.id,
      character: createDefaultCharacterProfile("Amulya"),
      characterLoaded: true,
    });

    await useApp.getState().resolveIdleRecovery("finish_at_idle");
    await flushMicrotasks();

    expect(characterAward).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "session_confirm",
        sourceId: liveSession.id,
      })
    );
  });

  it("awards confirmed sessions at full weight and manual sessions at 50% weight", async () => {
    const project = makeProject();
    const task = makeTask();
    const liveSession = makeFinishingSession({ durationSeconds: 30 * 60 });

    sessionsUpdate.mockResolvedValue({
      ...liveSession,
      state: "confirmed",
      paused: true,
    });
    sessionsCreate.mockResolvedValue({
      id: "55555555-5555-4555-8555-555555555555",
      taskId: task.id,
      projectId: project.id,
      billable: false,
      startedAt: 1_700_000_000_000,
      endedAt: 1_700_003_600_000,
      durationSeconds: 60 * 60, // 4 blocks -> 50% manual weight = 24 XP, 12 Gold
      paused: true,
      state: "confirmed",
    });
    characterAward.mockImplementation(async () => ({
      applied: true,
      profile: useApp.getState().character!,
      entry: null,
    }));

    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      projects: [project],
      tasks: [task],
      sessions: [liveSession],
      activeSessionId: liveSession.id,
      character: createDefaultCharacterProfile("Amulya"),
      characterLoaded: true,
    });

    await useApp.getState().confirmSession();
    await flushMicrotasks();

    // 30m live focus = 2 blocks -> 24 XP, 12 Gold
    expect(useApp.getState().character?.totalXp).toBe(24);
    expect(useApp.getState().character?.gold).toBe(12);

    await useApp.getState().addManualSession({
      projectId: project.id,
      taskId: task.id,
      startedAt: 1_700_000_000_000,
      endedAt: 1_700_003_600_000,
    });
    await flushMicrotasks();

    // + 60m manual focus at 50% = +24 XP, +12 Gold
    expect(useApp.getState().character?.totalXp).toBe(48);
    expect(useApp.getState().character?.gold).toBe(24);
  });

  it("handles shop purchase and custom reward redemption with clean rollback on server error", async () => {
    const startProfile: CharacterProfile = {
      ...createDefaultCharacterProfile("Amulya"),
      gold: 120,
      lifetimeGold: 120,
    };
    const reward: CustomReward = {
      id: "66666666-6666-4666-8666-666666666666",
      title: "Coffee walk",
      costGold: 50,
      icon: "Coffee",
      redeemCount: 0,
      archived: false,
      createdAt: 1_700_000_000_000,
    };

    useApp.setState({
      preferences: { ...DEFAULT_PREFERENCES, gameModeEnabled: true },
      character: startProfile,
      customRewards: [reward],
      characterLoaded: true,
    });

    // Purchase rollback when server rejects (`head_cap` costs 35G)
    characterPurchase.mockRejectedValueOnce(new Error("Server rejected purchase"));
    const failedBuy = await useApp.getState().purchaseCatalogItem("head_cap", true);
    expect(failedBuy).toBe(false);
    expect(useApp.getState().character?.gold).toBe(120);
    expect(useApp.getState().character?.ownedItemIds).not.toContain("head_cap");

    // Successful purchase
    characterPurchase.mockResolvedValueOnce({
      profile: {
        ...startProfile,
        gold: 85,
        ownedItemIds: [...startProfile.ownedItemIds, "head_cap"],
        equipped: { ...startProfile.equipped, headwear: "head_cap" },
      },
      entry: {
        id: "e-buy",
        idempotencyKey: "shop:head_cap",
        eventType: "shop_purchase",
        xpDelta: 0,
        goldDelta: -35,
        itemId: "head_cap",
        createdAt: Date.now(),
      },
    });
    const okBuy = await useApp.getState().purchaseCatalogItem("head_cap", true);
    expect(okBuy).toBe(true);
    expect(useApp.getState().character?.gold).toBe(85);
    expect(useApp.getState().character?.equipped.headwear).toBe("head_cap");

    // Custom reward redemption rollback on failure
    characterRedeemReward.mockRejectedValueOnce(new Error("Redeem error"));
    const failedRedeem = await useApp.getState().redeemCustomReward(reward.id);
    expect(failedRedeem).toBe(false);
    expect(useApp.getState().character?.gold).toBe(85);
    expect(useApp.getState().customRewards[0].redeemCount).toBe(0);

    // clearAll wipes all character state
    useApp.getState().clearAll();
    expect(useApp.getState().character).toBeNull();
    expect(useApp.getState().characterLedger).toEqual([]);
    expect(useApp.getState().customRewards).toEqual([]);
    expect(useApp.getState().characterAwardedKeys).toEqual([]);
    expect(useApp.getState().characterLoaded).toBe(false);
  });
});
