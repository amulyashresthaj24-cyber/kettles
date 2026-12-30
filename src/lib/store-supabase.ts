"use client";

/**
 * The app store: one Zustand store, assembled from slices.
 *
 *   store/types.ts           State, what persists, the set/get slices receive
 *   store/defaults.ts        DEFAULT_PREFERENCES
 *   store/model.ts           pure row helpers (session repair, project patches, id remaps)
 *   store/writes.ts          the write path: writeEntity, ordered lanes, optimistic helpers
 *   store/session-sync.ts    reading sessions from the server, incremental, and merging
 *   store/preferences-push.ts debounced preference writes
 *   store/slices/*.ts        the actions, grouped by area
 *
 * Components only ever use `useApp` from here.
 */

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { createDeferredStorage } from "./persist-storage";
import { getSyncEngine } from "./sync-engine";
import { onConnectionChange } from "./desktop";
import { DEFAULT_PREFERENCES } from "./store/defaults";
import { ackLocalSessionRepairs, freezeStaleRunning, normalizeSession, reconcileOpenTimers, remapStoreIds, repairCachedSessions, restoreCompletionAlarm } from "./store/model";
import type { PersistedState, State } from "./store/types";
import { createCalendarSlice } from "./store/slices/calendar";
import { createCharacterSlice } from "./store/slices/character";
import { createEntitiesSlice } from "./store/slices/entities";
import { createLoadingSlice } from "./store/slices/loading";
import { createPreferencesSlice } from "./store/slices/preferences";
import { createSessionsSlice } from "./store/slices/sessions";
import { createSharesSlice } from "./store/slices/shares";
import { bindSessionAckStore, clearSessionUnacked } from "./store/writes";

export { DEFAULT_PREFERENCES } from "./store/defaults";
export { remapStoreIds, repairStaleResumedAt } from "./store/model";
export { settleWrites } from "./store/writes";
export { isClosingSession } from "./store/slices/sessions";

export const useApp = create<State>()(
persist((set, get) => ({
  user: null,
  clients: [],
  projects: [],
  tasks: [],
  sessions: [],
  activeSessionId: null,
  pendingIdleRecoverySessionId: null,
  agentRuns: {},
  completionAlarmSessionId: null,
  selectedProjectId: null,
  selectedTaskId: null,
  selectedUrgency: "all",
  isLoading: false,
  error: null,
  lastDailyArchiveDate: undefined,
  initialLoadComplete: false,
  initialLoadError: null,
  reportShares: [],
  reportSharesLoaded: false,
  reportSharesLoadFailed: false,
  profile: null,
  profileLoaded: false,

  preferences: { ...DEFAULT_PREFERENCES },
  preferencesUpdatedAt: undefined,
  preferencesDirty: false,

  googleCalendar: undefined,
  googleCalendarLoaded: false,
  googleEvents: [],
  googleEventsRange: undefined,
  googleEventsLoading: false,
  googleCalendarError: undefined,

  character: null,
  characterLedger: [],
  customRewards: [],
  characterAwardedKeys: [],
  characterLoaded: false,
  lastRewardEvent: null,

  ...createPreferencesSlice(set, get),
  ...createCalendarSlice(set, get),
  ...createCharacterSlice(set, get),
  ...createEntitiesSlice(set, get),
  ...createSessionsSlice(set, get),
  ...createLoadingSlice(set, get),
  ...createSharesSlice(set, get),
}), {
  name: "flowmate-supabase-session-store",
  // Writes only when a persisted field changed, batched, and never throws.
  storage: createDeferredStorage<PersistedState>(),
  partialize: (state): PersistedState => ({
    // Persist confirmed logs too — previously only active/draft sessions were
    // kept, so offline or queued time-entry edits vanished on restart before
    // the sync queue could replay them.
    sessions: state.sessions,
    activeSessionId: state.activeSessionId,
    // The estimate alarm is a paused prompt. Without this id a reload leaves
    // the timer paused and Resume never rings again.
    completionAlarmSessionId: state.completionAlarmSessionId,
    // Without these the next launch cannot sync incrementally.
    sessionsCursor: state.sessionsCursor,
    sessionsFullSyncAt: state.sessionsFullSyncAt,
    preferences: state.preferences,
    // Both are needed to reconcile after a restart: without them an offline
    // edit looks older than the server and gets silently overwritten on load.
    preferencesUpdatedAt: state.preferencesUpdatedAt,
    preferencesDirty: state.preferencesDirty,
    // Cheap connection status only — avoids a flash of "not connected" on load.
    // Events go stale per view window and are re-fetched, so they stay out.
    googleCalendar: state.googleCalendar,
    // Optional Game Mode cache so avatar/level render immediately and
    // local idempotency keys survive reloads.
    character: state.character,
    customRewards: state.customRewards,
    characterAwardedKeys: state.characterAwardedKeys,
    // Daily caps count this ledger. Without it a reload looks like a fresh day
    // until the character read returns.
    characterLedger: state.characterLedger,
  }),
  onRehydrateStorage: () => (state) => {
    if (!state) return;
    const repaired = repairCachedSessions(state.sessions);
    const frozen = freezeStaleRunning(repaired);
    const reconciled = reconcileOpenTimers(frozen, state.activeSessionId);
    // Stamp repairs so the next load keeps them and resends them. A pause
    // written only into the cache used to lose to a still-running server row,
    // or win the merge and never get saved.
    state.sessions = ackLocalSessionRepairs(state.sessions, reconciled.sessions);
    state.activeSessionId = reconciled.activeSessionId;
    // Derived rather than persisted: an unresolved gap must survive a restart.
    state.pendingIdleRecoverySessionId =
      reconciled.sessions.find((s) => s.pendingIdleRecovery?.status === "pending")?.id ?? null;
    state.completionAlarmSessionId = restoreCompletionAlarm(
      reconciled.sessions,
      reconciled.activeSessionId
    );
    // Live agent runs are in-memory only.
    state.agentRuns = state.agentRuns ?? {};
  },
})
);

bindSessionAckStore(
  (patch) => useApp.setState(patch),
  () => useApp.getState()
);

// The sync engine rewrites its own queue when a replayed create gets a server
// id; the store's copies have to follow. Browser only: the static export
// prerenders this module in Node, where there is no queue.
if (typeof window !== "undefined") {
  getSyncEngine().subscribeIdRemaps((remap) => {
    useApp.setState((state) => remapStoreIds(state, remap));
    if (remap.entity === "tasks" || remap.entity === "sessions") {
      void useApp.getState().retryCharacterAward(
        remap.entity === "tasks" ? `task:${remap.remoteId}` : `session:${remap.remoteId}`
      );
    }
  });

  // A queued session write used to stay `unacked` after it landed, so the next
  // load preferred this device's older row over a newer edit from elsewhere.
  getSyncEngine().subscribeSyncSuccess((op) => {
    if (op.entity !== "sessions" || (op.action !== "update" && op.action !== "create")) return;
    const updatedAt = typeof op.payload.updatedAt === "number" ? op.payload.updatedAt : undefined;
    clearSessionUnacked(op.entityId, updatedAt);
  });

  // A workspace that never loaded (started offline, or the server was down)
  // loads as soon as the connection is back, rather than waiting for a retry.
  onConnectionChange((online) => {
    const state = useApp.getState();
    if (online && state.user && !state.initialLoadComplete && !state.isLoading) {
      void state.loadAll();
    }
  });
}
