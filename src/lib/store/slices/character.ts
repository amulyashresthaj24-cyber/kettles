/**
 * Game Mode (side mode) character slice: progression, customization,
 * idempotent reward grants, shop purchases, and custom real-life rewards.
 *
 * Strictly opt-in: reward hooks no-op whenever `preferences.gameModeEnabled`
 * is falsy, and reward persistence failures never block or roll back core
 * task or timer actions.
 */

import { uid } from "../../format";
import {
  applyCustomRewardRedeem,
  applyIdempotentAward,
  applyItemPurchase,
  calculateSessionReward,
  calculateTaskReward,
  computeAttributes,
  createDefaultCharacterProfile,
  localDateKeyFromMs,
  validateEquippedPatch,
} from "../../rpg";
import type {
  AwardOutcome,
  CharacterLedgerEntry,
  CharacterProfile,
  CustomReward,
} from "../../rpg/types";
import { api } from "../../supabase";
import { isRemoteId, normalizeSession } from "../model";
import type { GetState, SetState, State } from "../types";

const MAX_CACHED_KEYS = 500;
const MAX_LEDGER_ENTRIES = 100;

export type CharacterSlice = Pick<
  State,
  | "loadCharacter"
  | "updateCharacterCustomization"
  | "awardTaskCompletion"
  | "awardSessionConfirmation"
  | "retryCharacterAward"
  | "purchaseCatalogItem"
  | "addCustomReward"
  | "updateCustomReward"
  | "archiveCustomReward"
  | "redeemCustomReward"
  | "dismissRewardToast"
>;

function appendBoundedKeys(existing: readonly string[], additions: readonly string[]): string[] {
  const seen = new Set(existing);
  const next = [...existing];
  for (const key of additions) {
    if (!key || seen.has(key)) continue;
    seen.add(key);
    next.push(key);
  }
  return next.length > MAX_CACHED_KEYS ? next.slice(next.length - MAX_CACHED_KEYS) : next;
}

function countTasksRewardedOnDate(
  ledger: readonly CharacterLedgerEntry[],
  dateKey: string
): number {
  let count = 0;
  for (const entry of ledger) {
    if (entry.eventType !== "task_complete") continue;
    const entryDate =
      typeof entry.metadata?.activeDate === "string"
        ? entry.metadata.activeDate
        : localDateKeyFromMs(entry.createdAt);
    if (entryDate === dateKey) count += 1;
  }
  return count;
}

function countFocusBlocksRewardedOnDate(
  ledger: readonly CharacterLedgerEntry[],
  dateKey: string
): number {
  let blocks = 0;
  for (const entry of ledger) {
    if (entry.eventType !== "session_confirm" && entry.eventType !== "manual_session") {
      continue;
    }
    const entryDate =
      typeof entry.metadata?.activeDate === "string"
        ? entry.metadata.activeDate
        : localDateKeyFromMs(entry.createdAt);
    if (entryDate !== dateKey) continue;
    const metaBlocks = Number(entry.metadata?.blocksAwarded ?? 0);
    if (Number.isFinite(metaBlocks) && metaBlocks > 0) blocks += metaBlocks;
  }
  return blocks;
}

function storedAwardDate(get: GetState, idempotencyKey: string): string | undefined {
  const entry = get().characterLedger.find((row) => row.idempotencyKey === idempotencyKey);
  return typeof entry?.metadata?.activeDate === "string" ? entry.metadata.activeDate : undefined;
}

function currentMomentumAttribute(profile: CharacterProfile): number {
  // Momentum is streak plus gear. Scanning every task and session here used to
  // run on every award and did not change the drop chance.
  return computeAttributes({
    archetype: profile.archetype,
    equipped: profile.equipped,
    completedTaskCount: 0,
    confirmedFocusMinutes: 0,
    streakDays: profile.streakDays,
    streakGraceTokens: profile.streakGraceTokens,
  }).total.momentum;
}

function ensureLocalProfile(get: GetState): CharacterProfile {
  return (
    get().character ??
    createDefaultCharacterProfile(get().profile?.fullName ?? get().user?.name ?? "Focus Explorer")
  );
}

async function persistAward({
  idempotencyKey,
  eventType,
  sourceId,
  activeDate,
  metadata,
  set,
  get,
}: {
  idempotencyKey: string;
  eventType: "task_complete" | "session_confirm" | "manual_session";
  sourceId: string;
  activeDate: string;
  metadata: Record<string, unknown>;
  set: SetState;
  get: GetState;
}): Promise<boolean> {
  try {
    const res = await api.character.award({
      idempotencyKey,
      eventType,
      sourceId,
      xpDelta: 0,
      goldDelta: 0,
      activeDate,
      metadata: { ...metadata, activeDate },
    });
    const reconciledLedger = res.entry
      ? [
          res.entry,
          ...get().characterLedger.filter(
            (entry) =>
              !(entry.id.startsWith("local_") && entry.idempotencyKey === idempotencyKey)
          ),
        ].slice(0, MAX_LEDGER_ENTRIES)
      : get().characterLedger.filter(
          (entry) => !(entry.id.startsWith("local_") && entry.idempotencyKey === idempotencyKey)
        );
    set({
      character: res.profile,
      characterLedger: reconciledLedger,
      characterAwardedKeys: appendBoundedKeys(get().characterAwardedKeys, [idempotencyKey]),
      characterLoaded: true,
    });
    return true;
  } catch (error) {
    console.error("Failed to persist character reward:", error);
    return false;
  }
}

export const createCharacterSlice = (set: SetState, get: GetState): CharacterSlice => ({
  loadCharacter: async () => {
    try {
      const payload = await api.character.get();
      const mergedKeys = appendBoundedKeys(
        get().characterAwardedKeys,
        payload.awardedKeys ?? payload.ledger.map((e) => e.idempotencyKey)
      );
      const serverKeys = new Set(
        payload.awardedKeys ?? payload.ledger.map((entry) => entry.idempotencyKey)
      );
      // The bootstrap ledger is the latest 100 rows. An older synced award is
      // missing from that list, and retrying it on every load used to stall
      // Game Mode. Only keys that still have a local ledger row can be unsynced.
      const localLedgerKeys = new Set(get().characterLedger.map((entry) => entry.idempotencyKey));
      const pending = mergedKeys.filter((key) => !serverKeys.has(key) && localLedgerKeys.has(key));
      const localProfile = get().character;
      const pendingKeys = new Set(pending);
      // Keep unsynced local ledger rows. Replacing the ledger first makes the
      // daily cap look empty, so another award can land before the retry sends.
      const pendingLedger = get().characterLedger.filter(
        (entry) => pendingKeys.has(entry.idempotencyKey)
      );
      // A local award can land before its task or session has a server id.
      // Replacing the profile first drops that XP until the retry can send it.
      // A wardrobe save can finish after this read started. The older profile
      // must not put the previous look back on screen.
      const loadedProfile =
        localProfile && (localProfile.updatedAt ?? 0) > (payload.profile.updatedAt ?? 0)
          ? localProfile
          : payload.profile;
      const serverRewardIds = new Set(payload.customRewards.map((reward) => reward.id));
      // A create still on the wire has a local id the server list does not have
      // yet. Replacing the list would drop that reward until the next reload.
      const pendingRewards = get().customRewards.filter(
        (reward) => !isRemoteId(reward.id) && !serverRewardIds.has(reward.id)
      );
      set({
        character: pending.length > 0 && localProfile ? localProfile : loadedProfile,
        characterLedger: [...pendingLedger, ...payload.ledger].slice(0, MAX_LEDGER_ENTRIES),
        customRewards: [...pendingRewards, ...payload.customRewards],
        characterAwardedKeys: mergedKeys,
        characterLoaded: true,
      });
      let blocked = false;
      for (const key of pending) {
        const sent = await get().retryCharacterAward(key);
        if (!sent) blocked = true;
      }
      // A later retry can still be blocked after an earlier one landed. Rolling
      // back to the pre-load profile would drop the award the server just stored.
      if (blocked && localProfile) {
        const current = get().character;
        const serverAhead =
          !!current &&
          (current.totalXp > localProfile.totalXp ||
            (current.totalXp === localProfile.totalXp && current.gold > localProfile.gold));
        if (!serverAhead) set({ character: localProfile });
      }
      return get().character ?? payload.profile;
    } catch (error) {
      console.error("Failed to load character profile:", error);
      return null;
    }
  },

  updateCharacterCustomization: async (patch) => {
    const prev = ensureLocalProfile(get);
    if (patch.equipped) {
      const err = validateEquippedPatch(patch.equipped, prev.ownedItemIds);
      if (err) {
        set({ error: err });
        return null;
      }
    }

    const optimistic: CharacterProfile = {
      ...prev,
      ...(patch.displayName !== undefined ? { displayName: patch.displayName.trim() || prev.displayName } : {}),
      ...(patch.archetype !== undefined ? { archetype: patch.archetype } : {}),
      ...(patch.titleId !== undefined ? { titleId: patch.titleId } : {}),
      appearance: patch.appearance ? { ...prev.appearance, ...patch.appearance } : prev.appearance,
      equipped: patch.equipped ? { ...prev.equipped, ...patch.equipped } : prev.equipped,
      updatedAt: Date.now(),
    };
    set({ character: optimistic, error: null });

    try {
      const { profile } = await api.character.updateProfile(patch);
      set({ character: profile, characterLoaded: true });
      return profile;
    } catch (error) {
      set({
        character: prev,
        error: error instanceof Error ? error.message : "Failed to update character",
      });
      return null;
    }
  },

  awardTaskCompletion: async (task) => {
    if (!get().preferences?.gameModeEnabled) return null;

    const nowMs = Date.now();
    const activeDate = localDateKeyFromMs(nowMs);
    const profile = ensureLocalProfile(get);
    const existingKeys = new Set(get().characterAwardedKeys);
    const tasksRewardedToday = countTasksRewardedOnDate(get().characterLedger, activeDate);
    const momentum = currentMomentumAttribute(profile);

    const computed = calculateTaskReward({
      taskId: task.id,
      urgency: task.urgency,
      estimateMinutes: task.estimateMinutes,
      streakDays: profile.streakDays,
      tasksRewardedToday,
      ownedItemIds: profile.ownedItemIds,
      momentumAttribute: momentum,
    });

    const outcome = applyIdempotentAward(
      profile,
      existingKeys,
      {
        idempotencyKey: computed.idempotencyKey,
        eventType: "task_complete",
        sourceId: task.id,
        label: `Completed: ${task.title}`,
        xpDelta: computed.xpDelta,
        goldDelta: computed.goldDelta,
        droppedItemId: computed.droppedItemId,
        activeDate,
        metadata: {
          activeDate,
          urgency: task.urgency,
          estimateMinutes: task.estimateMinutes ?? null,
          dailyCapTier: computed.dailyCapTier,
        },
      },
      nowMs
    );

    if (!outcome.applied) return outcome;

    const showToast = get().preferences?.gameRewardToastsEnabled !== false;
    set({
      character: outcome.profile,
      characterLedger: [...outcome.entries, ...get().characterLedger].slice(0, MAX_LEDGER_ENTRIES),
      characterAwardedKeys: appendBoundedKeys(get().characterAwardedKeys, [
        computed.idempotencyKey,
      ]),
      ...(showToast ? { lastRewardEvent: outcome.toast } : {}),
    });

    if (!isRemoteId(task.id)) return outcome;

    try {
      const res = await api.character.award({
        idempotencyKey: computed.idempotencyKey,
        eventType: "task_complete",
        sourceId: task.id,
        xpDelta: computed.xpDelta,
        goldDelta: computed.goldDelta,
        levelBonusGold: outcome.levelBonusGold,
        itemId: outcome.toast?.droppedItemId ?? null,
        activeDate,
        streakDays: outcome.profile.streakDays,
        longestStreakDays: outcome.profile.longestStreakDays,
        streakGraceTokens: outcome.profile.streakGraceTokens,
        metadata: {
          activeDate,
          label: `Completed: ${task.title}`,
          urgency: task.urgency,
          estimateMinutes: task.estimateMinutes ?? null,
          levelBonusGold: outcome.levelBonusGold > 0 ? outcome.levelBonusGold : undefined,
        },
      });

      if (!res.applied) {
        // Already banked on another device — reconcile to authoritative server profile.
        set({
          character: res.profile,
          characterLedger: get().characterLedger.filter(
            (e) =>
              !(
                e.id.startsWith("local_") &&
                e.idempotencyKey === computed.idempotencyKey
              )
          ),
          lastRewardEvent:
            get().lastRewardEvent?.idempotencyKey === computed.idempotencyKey
              ? null
              : get().lastRewardEvent,
        });
        return {
          ...outcome,
          applied: false,
          profile: res.profile,
          entries: [],
          toast: null,
        };
      }

      const reconciledLedger = res.entry
        ? [
            res.entry,
            ...get().characterLedger.filter(
              (e) =>
                !(
                  e.id.startsWith("local_") &&
                  e.idempotencyKey === computed.idempotencyKey
                )
            ),
          ].slice(0, MAX_LEDGER_ENTRIES)
        : get().characterLedger;

      set({
        character: res.profile,
        characterLedger: reconciledLedger,
        characterLoaded: true,
      });
      return { ...outcome, profile: res.profile };
    } catch (error) {
      // Never throw or block task completion on an optional RPG write failure.
      console.error("Failed to persist task completion reward:", error);
      return outcome;
    }
  },

  awardSessionConfirmation: async (session, isManual = false) => {
    if (!get().preferences?.gameModeEnabled) return null;

    const nowMs = Date.now();
    const activeDate = localDateKeyFromMs(nowMs);
    const profile = ensureLocalProfile(get);
    const existingKeys = new Set(get().characterAwardedKeys);
    const focusBlocksRewardedToday = countFocusBlocksRewardedOnDate(
      get().characterLedger,
      activeDate
    );
    const momentum = currentMomentumAttribute(profile);

    const computed = calculateSessionReward({
      sessionId: session.id,
      durationSeconds: session.durationSeconds,
      estimateMinutes: session.estimateMinutes,
      isManual,
      streakDays: profile.streakDays,
      focusBlocksRewardedToday,
      ownedItemIds: profile.ownedItemIds,
      momentumAttribute: momentum,
    });

    const minutes = Math.round(Math.max(0, session.durationSeconds) / 60);
    const label = isManual
      ? `Logged ${minutes}m manual session`
      : `Confirmed ${minutes}m focus session`;

    const outcome: AwardOutcome = applyIdempotentAward(
      profile,
      existingKeys,
      {
        idempotencyKey: computed.idempotencyKey,
        eventType: computed.eventType,
        sourceId: session.id,
        label,
        xpDelta: computed.xpDelta,
        goldDelta: computed.goldDelta,
        droppedItemId: computed.droppedItemId,
        activeDate,
        metadata: {
          activeDate,
          durationSeconds: session.durationSeconds,
          blocksAwarded: computed.blocksAwarded ?? 0,
          estimateBonusApplied: computed.estimateBonusApplied ?? false,
          dailyCapTier: computed.dailyCapTier,
        },
      },
      nowMs
    );

    if (!outcome.applied) return outcome;

    const showToast = get().preferences?.gameRewardToastsEnabled !== false;
    set({
      character: outcome.profile,
      characterLedger: [...outcome.entries, ...get().characterLedger].slice(0, MAX_LEDGER_ENTRIES),
      characterAwardedKeys: appendBoundedKeys(get().characterAwardedKeys, [
        computed.idempotencyKey,
      ]),
      ...(showToast ? { lastRewardEvent: outcome.toast } : {}),
    });

    if (!isRemoteId(session.id)) return outcome;

    try {
      const res = await api.character.award({
        idempotencyKey: computed.idempotencyKey,
        eventType: computed.eventType,
        sourceId: session.id,
        xpDelta: computed.xpDelta,
        goldDelta: computed.goldDelta,
        levelBonusGold: outcome.levelBonusGold,
        itemId: outcome.toast?.droppedItemId ?? null,
        activeDate,
        streakDays: outcome.profile.streakDays,
        longestStreakDays: outcome.profile.longestStreakDays,
        streakGraceTokens: outcome.profile.streakGraceTokens,
        metadata: {
          activeDate,
          label,
          durationSeconds: session.durationSeconds,
          blocksAwarded: computed.blocksAwarded ?? 0,
          estimateBonusApplied: computed.estimateBonusApplied ?? false,
          levelBonusGold: outcome.levelBonusGold > 0 ? outcome.levelBonusGold : undefined,
        },
      });

      if (!res.applied) {
        set({
          character: res.profile,
          characterLedger: get().characterLedger.filter(
            (e) =>
              !(
                e.id.startsWith("local_") &&
                e.idempotencyKey === computed.idempotencyKey
              )
          ),
          lastRewardEvent:
            get().lastRewardEvent?.idempotencyKey === computed.idempotencyKey
              ? null
              : get().lastRewardEvent,
        });
        return {
          ...outcome,
          applied: false,
          profile: res.profile,
          entries: [],
          toast: null,
        };
      }

      const reconciledLedger = res.entry
        ? [
            res.entry,
            ...get().characterLedger.filter(
              (e) =>
                !(
                  e.id.startsWith("local_") &&
                  e.idempotencyKey === computed.idempotencyKey
                )
            ),
          ].slice(0, MAX_LEDGER_ENTRIES)
        : get().characterLedger;

      set({
        character: res.profile,
        characterLedger: reconciledLedger,
        characterLoaded: true,
      });
      return { ...outcome, profile: res.profile };
    } catch (error) {
      console.error("Failed to persist session confirmation reward:", error);
      return outcome;
    }
  },

  retryCharacterAward: async (idempotencyKey) => {
    if (!get().preferences?.gameModeEnabled) return false;
    if (!get().characterAwardedKeys.includes(idempotencyKey)) return false;

    if (idempotencyKey.startsWith("task:")) {
      const taskId = idempotencyKey.slice("task:".length);
      const task = get().tasks.find((row) => row.id === taskId);
      if (!task || task.status !== "done" || !isRemoteId(task.id)) return false;
      return persistAward({
        idempotencyKey,
        eventType: "task_complete",
        sourceId: task.id,
        // The retry can land after midnight. Keep the day the award was first
        // granted; a task completed yesterday still belongs to that day.
        activeDate:
          storedAwardDate(get, idempotencyKey) ??
          localDateKeyFromMs(task.completedAt ?? Date.now()),
        metadata: { label: `Completed: ${task.title}` },
        set,
        get,
      });
    }

    if (idempotencyKey.startsWith("session:")) {
      const sessionId = idempotencyKey.slice("session:".length);
      const session = get().sessions.find((row) => row.id === sessionId);
      if (!session || normalizeSession(session).state !== "confirmed" || !isRemoteId(session.id)) {
        return false;
      }
      const isManual = session.source === "manual";
      return persistAward({
        idempotencyKey,
        eventType: isManual ? "manual_session" : "session_confirm",
        sourceId: session.id,
        // Confirming or logging is the award moment. A session can end on the
        // previous day, so endedAt is the wrong fallback after midnight.
        activeDate:
          storedAwardDate(get, idempotencyKey) ??
          localDateKeyFromMs(session.updatedAt ?? Date.now()),
        metadata: { label: isManual ? "Logged manual session" : "Confirmed focus session" },
        set,
        get,
      });
    }
    return false;
  },

  purchaseCatalogItem: async (itemId, autoEquip = true) => {
    const prevProfile = ensureLocalProfile(get);
    const prevLedger = get().characterLedger;
    const result = applyItemPurchase(prevProfile, itemId, Date.now(), autoEquip);
    if (!result.ok) {
      set({ error: result.error });
      return false;
    }

    set({
      character: result.profile,
      characterLedger: [result.entry, ...prevLedger].slice(0, MAX_LEDGER_ENTRIES),
      error: null,
    });

    try {
      const res = await api.character.purchase(itemId, autoEquip);
      set({
        character: res.profile,
        characterLedger: [res.entry, ...prevLedger].slice(0, MAX_LEDGER_ENTRIES),
        characterAwardedKeys: appendBoundedKeys(get().characterAwardedKeys, [
          res.entry.idempotencyKey,
        ]),
        characterLoaded: true,
      });
      return true;
    } catch (error) {
      set({
        character: prevProfile,
        characterLedger: prevLedger,
        error: error instanceof Error ? error.message : "Failed to purchase item",
      });
      return false;
    }
  },

  addCustomReward: async (input) => {
    const title = input.title.trim();
    const costGold = Math.floor(input.costGold);
    if (!title || !Number.isFinite(costGold) || costGold < 1) {
      set({ error: "Reward title and positive Gold cost are required" });
      return null;
    }

    const prevRewards = get().customRewards;
    const local: CustomReward = {
      id: uid(),
      title,
      notes: input.notes?.trim() || undefined,
      costGold,
      icon: input.icon?.trim() || "Gift",
      redeemCount: 0,
      archived: false,
      createdAt: Date.now(),
    };
    set({ customRewards: [local, ...prevRewards], error: null });

    try {
      const { reward } = await api.character.createReward({
        title,
        notes: local.notes,
        costGold,
        icon: local.icon,
      });
      set({
        customRewards: get()
          .customRewards.map((r) => (r.id === local.id ? reward : r))
          .filter((r, index, rows) => rows.findIndex((other) => other.id === r.id) === index),
      });
      return reward;
    } catch (error) {
      set({
        customRewards: prevRewards,
        error: error instanceof Error ? error.message : "Failed to create custom reward",
      });
      return null;
    }
  },

  updateCustomReward: async (id, patch) => {
    const prevRewards = get().customRewards;
    const existing = prevRewards.find((r) => r.id === id);
    if (!existing) return null;

    const optimistic: CustomReward = {
      ...existing,
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.notes !== undefined ? { notes: patch.notes ?? undefined } : {}),
      ...(patch.costGold !== undefined ? { costGold: Math.floor(patch.costGold) } : {}),
      ...(patch.icon !== undefined ? { icon: patch.icon } : {}),
      ...(patch.archived !== undefined ? { archived: patch.archived } : {}),
      updatedAt: Date.now(),
    };
    set({
      customRewards: optimistic.archived
        ? prevRewards.filter((r) => r.id !== id)
        : prevRewards.map((r) => (r.id === id ? optimistic : r)),
      error: null,
    });

    try {
      const { reward } = await api.character.updateReward(id, patch);
      set({
        customRewards: reward.archived
          ? get().customRewards.filter((r) => r.id !== id)
          : get().customRewards.map((r) => (r.id === id ? reward : r)),
      });
      return reward;
    } catch (error) {
      set({
        customRewards: prevRewards,
        error: error instanceof Error ? error.message : "Failed to update custom reward",
      });
      return null;
    }
  },

  archiveCustomReward: async (id) => {
    await get().updateCustomReward(id, { archived: true });
  },

  redeemCustomReward: async (id) => {
    const prevProfile = ensureLocalProfile(get);
    const prevRewards = get().customRewards;
    const prevLedger = get().characterLedger;
    const reward = prevRewards.find((r) => r.id === id);
    if (!reward) {
      set({ error: "Reward not found" });
      return false;
    }

    const result = applyCustomRewardRedeem(prevProfile, reward, Date.now());
    if (!result.ok) {
      set({ error: result.error });
      return false;
    }

    set({
      character: result.profile,
      customRewards: prevRewards.map((r) => (r.id === id ? result.reward : r)),
      characterLedger: [result.entry, ...prevLedger].slice(0, MAX_LEDGER_ENTRIES),
      error: null,
    });

    try {
      const res = await api.character.redeemReward(id);
      set({
        character: res.profile,
        customRewards: prevRewards.map((r) => (r.id === id ? res.reward : r)),
        characterLedger: [res.entry, ...prevLedger].slice(0, MAX_LEDGER_ENTRIES),
        characterAwardedKeys: appendBoundedKeys(get().characterAwardedKeys, [
          res.entry.idempotencyKey,
        ]),
        characterLoaded: true,
      });
      return true;
    } catch (error) {
      set({
        character: prevProfile,
        customRewards: prevRewards,
        characterLedger: prevLedger,
        error: error instanceof Error ? error.message : "Failed to redeem reward",
      });
      return false;
    }
  },

  dismissRewardToast: () => set({ lastRewardEvent: null }),
});
