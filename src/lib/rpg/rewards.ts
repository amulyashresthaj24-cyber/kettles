/**
 * Pure RPG reward calculation, deterministic loot drops, and idempotent
 * anti-farm ledger reducers.
 *
 * Positive-only invariant: task/session rewards NEVER produce negative XP or
 * Gold, and duplicate idempotency keys NEVER re-apply rewards.
 */

import type { Urgency } from "../types";
import { getCatalogItem, getDropPool, isEquipSlot } from "./catalog";
import {
  advanceStreak,
  levelProgressFromXp,
  levelUpGoldBetween,
  streakMultiplier,
} from "./progression";
import type {
  AwardOutcome,
  AwardRequest,
  CharacterLedgerEntry,
  CharacterProfile,
  ComputedReward,
  CustomReward,
  SessionRewardInput,
  TaskRewardInput,
} from "./types";

// ---------------------------------------------------------------------------
// Economy constants (Docs/character-rpg-plan.md §4)
// ---------------------------------------------------------------------------

export const TASK_REWARD_TABLE: Record<
  Urgency,
  { xp: number; gold: number; dropChance: number }
> = {
  low: { xp: 15, gold: 8, dropChance: 0.08 },
  normal: { xp: 25, gold: 14, dropChance: 0.14 },
  high: { xp: 40, gold: 22, dropChance: 0.22 },
  urgent: { xp: 55, gold: 30, dropChance: 0.3 },
};

/** Full task rewards for tasks 1..15/day, 50% for 16..30/day, 0 beyond 30/day. */
export const DAILY_TASK_FULL_CAP = 15;
export const DAILY_TASK_HALF_CAP = 30;

/** Focus sessions under 5 minutes earn 0 to prevent accidental start/stop farming. */
export const MIN_SESSION_REWARD_SECONDS = 300;
export const SESSION_BLOCK_SECONDS = 900; // 15 minutes
export const SESSION_XP_PER_BLOCK = 12;
export const SESSION_GOLD_PER_BLOCK = 6;
export const SESSION_ESTIMATE_BONUS_XP = 15;
export const SESSION_ESTIMATE_BONUS_GOLD = 8;
export const SESSION_ESTIMATE_MIN_MINUTES = 15;
export const SESSION_ESTIMATE_COMPLETION_RATIO = 0.8;
export const DAILY_SESSION_MAX_BLOCKS = 32; // 8 hours/day
export const MANUAL_SESSION_WEIGHT = 0.5;

// ---------------------------------------------------------------------------
// Deterministic Idempotency Keys
// ---------------------------------------------------------------------------

export const taskRewardKey = (taskId: string) => `task:${taskId}`;
export const sessionRewardKey = (sessionId: string) => `session:${sessionId}`;
export const levelBonusKey = (level: number) => `level:${level}`;
export const shopPurchaseKey = (itemId: string) => `shop:${itemId}`;
export const customRewardRedeemKey = (rewardId: string, redeemIndex: number) =>
  `redeem:${rewardId}:${redeemIndex}`;

// ---------------------------------------------------------------------------
// Deterministic Hash & Loot Drop Roll
// ---------------------------------------------------------------------------

/** FNV-1a 32-bit unsigned hash for reproducible, Clock/Math.random-free drop rolls. */
export function hashKey(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministic collectible drop roll seeded by `idempotencyKey`.
 * Momentum attribute adds +0.5% per point (capped at +10%).
 */
export function rollLootDrop(
  idempotencyKey: string,
  baseDropChance: number,
  ownedItemIds: readonly string[],
  momentumAttribute = 0
): string | null {
  if (baseDropChance <= 0) return null;
  const owned = new Set(ownedItemIds);
  const available = getDropPool().filter((item) => !owned.has(item.id));
  if (available.length === 0) return null;

  const momentumBonus = Math.min(0.1, Math.max(0, momentumAttribute) * 0.005);
  const effectiveChance = Math.min(0.95, baseDropChance + momentumBonus);
  const roll = (hashKey(idempotencyKey) % 10000) / 10000;
  if (roll >= effectiveChance) return null;

  const pickIndex = hashKey(`${idempotencyKey}:pick`) % available.length;
  return available[pickIndex].id;
}

// ---------------------------------------------------------------------------
// Reward Calculators
// ---------------------------------------------------------------------------

/** Compute XP, Gold, and deterministic loot drop for completing a task. */
export function calculateTaskReward(input: TaskRewardInput): ComputedReward {
  const key = taskRewardKey(input.taskId);
  const base = TASK_REWARD_TABLE[input.urgency] ?? TASK_REWARD_TABLE.normal;
  const rewardedSoFar = Math.max(0, Math.floor(input.tasksRewardedToday));

  let dailyCapTier: "full" | "half" | "capped" = "full";
  let capMultiplier = 1;
  if (rewardedSoFar >= DAILY_TASK_HALF_CAP) {
    dailyCapTier = "capped";
    capMultiplier = 0;
  } else if (rewardedSoFar >= DAILY_TASK_FULL_CAP) {
    dailyCapTier = "half";
    capMultiplier = 0.5;
  }

  if (capMultiplier === 0) {
    return {
      idempotencyKey: key,
      eventType: "task_complete",
      sourceId: input.taskId,
      xpDelta: 0,
      goldDelta: 0,
      droppedItemId: null,
      dailyCapTier,
    };
  }

  const estimateMinutes = Math.max(0, input.estimateMinutes ?? 0);
  const estimateBonusMultiplier =
    1 + Math.min(0.6, Math.floor(estimateMinutes / 30) * 0.15);
  const strMult = streakMultiplier(input.streakDays);

  const xpDelta = Math.max(
    0,
    Math.round(base.xp * estimateBonusMultiplier * strMult * capMultiplier)
  );
  const goldDelta = Math.max(
    0,
    Math.round(base.gold * estimateBonusMultiplier * strMult * capMultiplier)
  );
  const droppedItemId = rollLootDrop(
    key,
    base.dropChance * capMultiplier,
    input.ownedItemIds,
    input.momentumAttribute ?? 0
  );

  return {
    idempotencyKey: key,
    eventType: "task_complete",
    sourceId: input.taskId,
    xpDelta,
    goldDelta,
    droppedItemId,
    dailyCapTier,
  };
}

/** Compute XP, Gold, and deterministic loot drop for a confirmed focus session. */
export function calculateSessionReward(input: SessionRewardInput): ComputedReward {
  const key = sessionRewardKey(input.sessionId);
  const eventType = input.isManual ? "manual_session" : "session_confirm";
  const durationSeconds = Math.max(0, Math.floor(input.durationSeconds));

  if (durationSeconds < MIN_SESSION_REWARD_SECONDS) {
    return {
      idempotencyKey: key,
      eventType,
      sourceId: input.sessionId,
      xpDelta: 0,
      goldDelta: 0,
      droppedItemId: null,
      blocksAwarded: 0,
      estimateBonusApplied: false,
      dailyCapTier: "full",
    };
  }

  const remainingBlocks = Math.max(
    0,
    DAILY_SESSION_MAX_BLOCKS - Math.max(0, Math.floor(input.focusBlocksRewardedToday))
  );
  const rawBlocks = Math.floor(durationSeconds / SESSION_BLOCK_SECONDS);
  const blocksAwarded = Math.min(rawBlocks, remainingBlocks);

  const estimateMinutes = Math.max(0, input.estimateMinutes ?? 0);
  const estimateBonusApplied =
    remainingBlocks > 0 &&
    estimateMinutes >= SESSION_ESTIMATE_MIN_MINUTES &&
    durationSeconds >= estimateMinutes * 60 * SESSION_ESTIMATE_COMPLETION_RATIO;

  if (blocksAwarded === 0 && !estimateBonusApplied) {
    return {
      idempotencyKey: key,
      eventType,
      sourceId: input.sessionId,
      xpDelta: 0,
      goldDelta: 0,
      droppedItemId: null,
      blocksAwarded: 0,
      estimateBonusApplied: false,
      dailyCapTier: remainingBlocks === 0 ? "capped" : "full",
    };
  }

  const weight = input.isManual ? MANUAL_SESSION_WEIGHT : 1;
  const strMult = streakMultiplier(input.streakDays);

  const rawXp =
    blocksAwarded * SESSION_XP_PER_BLOCK +
    (estimateBonusApplied ? SESSION_ESTIMATE_BONUS_XP : 0);
  const rawGold =
    blocksAwarded * SESSION_GOLD_PER_BLOCK +
    (estimateBonusApplied ? SESSION_ESTIMATE_BONUS_GOLD : 0);

  const xpDelta = Math.max(0, Math.round(rawXp * weight * strMult));
  const goldDelta = Math.max(0, Math.round(rawGold * weight * strMult));

  const baseDropChance =
    durationSeconds >= 3000 ? 0.28 : durationSeconds >= 1500 ? 0.18 : 0;
  const droppedItemId = rollLootDrop(
    key,
    baseDropChance * weight,
    input.ownedItemIds,
    input.momentumAttribute ?? 0
  );

  return {
    idempotencyKey: key,
    eventType,
    sourceId: input.sessionId,
    xpDelta,
    goldDelta,
    droppedItemId,
    blocksAwarded,
    estimateBonusApplied,
    dailyCapTier: rawBlocks > remainingBlocks ? "capped" : "full",
  };
}

// ---------------------------------------------------------------------------
// Idempotent Reducers (Optimistic Client + Pure Testing)
// ---------------------------------------------------------------------------

/**
 * Apply a positive-only reward event idempotently against a profile and the set
 * of already-sealed idempotency keys.
 */
export function applyIdempotentAward(
  profile: CharacterProfile,
  existingKeys: ReadonlySet<string>,
  request: AwardRequest,
  nowMs: number
): AwardOutcome {
  const beforeLevel = levelProgressFromXp(profile.totalXp).level;

  if (!request.idempotencyKey || existingKeys.has(request.idempotencyKey)) {
    return {
      applied: false,
      profile,
      entries: [],
      leveledUp: false,
      newLevel: beforeLevel,
      levelBonusGold: 0,
      toast: null,
    };
  }

  // Positive-only guarantee: clamp reward deltas at >= 0
  const xpDelta = Math.max(0, Math.floor(Number.isFinite(request.xpDelta) ? request.xpDelta : 0));
  const goldDelta = Math.max(
    0,
    Math.floor(Number.isFinite(request.goldDelta) ? request.goldDelta : 0)
  );
  const droppedItem =
    request.droppedItemId && !profile.ownedItemIds.includes(request.droppedItemId)
      ? getCatalogItem(request.droppedItemId) ?? null
      : null;

  if (xpDelta === 0 && goldDelta === 0 && !droppedItem) {
    return {
      applied: false,
      profile,
      entries: [],
      leveledUp: false,
      newLevel: beforeLevel,
      levelBonusGold: 0,
      toast: null,
    };
  }

  const nextTotalXp = profile.totalXp + xpDelta;
  const afterLevel = levelProgressFromXp(nextTotalXp).level;
  const leveledUp = afterLevel > beforeLevel;
  const levelBonusGold = leveledUp ? levelUpGoldBetween(beforeLevel, afterLevel) : 0;

  const streak = advanceStreak(profile, request.activeDate);
  const totalGoldGain = goldDelta + levelBonusGold;
  const nextOwned = droppedItem
    ? [...profile.ownedItemIds, droppedItem.id]
    : profile.ownedItemIds;

  const nextProfile: CharacterProfile = {
    ...profile,
    totalXp: nextTotalXp,
    gold: profile.gold + totalGoldGain,
    lifetimeGold: profile.lifetimeGold + totalGoldGain,
    streakDays: streak.streakDays,
    longestStreakDays: streak.longestStreakDays,
    lastActiveDate: streak.lastActiveDate,
    streakGraceTokens: streak.streakGraceTokens,
    ownedItemIds: nextOwned,
    updatedAt: nowMs,
  };

  const primaryEntry: CharacterLedgerEntry = {
    id: `local_${request.idempotencyKey}_${nowMs}`,
    idempotencyKey: request.idempotencyKey,
    eventType: request.eventType,
    sourceId: request.sourceId ?? null,
    xpDelta,
    goldDelta,
    itemId: droppedItem?.id ?? null,
    metadata: {
      ...(request.metadata ?? {}),
      label: request.label,
      levelBonusGold: levelBonusGold > 0 ? levelBonusGold : undefined,
    },
    createdAt: nowMs,
  };

  const entries: CharacterLedgerEntry[] = [primaryEntry];
  if (leveledUp) {
    entries.unshift({
      id: `local_level_${afterLevel}_${nowMs}`,
      idempotencyKey: levelBonusKey(afterLevel),
      eventType: "level_up_bonus",
      sourceId: request.sourceId ?? null,
      xpDelta: 0,
      goldDelta: levelBonusGold,
      itemId: null,
      metadata: { newLevel: afterLevel },
      createdAt: nowMs,
    });
  }

  return {
    applied: true,
    profile: nextProfile,
    entries,
    leveledUp,
    newLevel: afterLevel,
    levelBonusGold,
    toast: {
      id: `toast_${request.idempotencyKey}_${nowMs}`,
      idempotencyKey: request.idempotencyKey,
      label: request.label,
      xpDelta,
      goldDelta,
      leveledUp,
      newLevel: leveledUp ? afterLevel : undefined,
      levelBonusGold: levelBonusGold > 0 ? levelBonusGold : undefined,
      droppedItemId: droppedItem?.id ?? null,
      droppedItemName: droppedItem?.name ?? null,
    },
  };
}

export interface PurchaseResult {
  ok: true;
  profile: CharacterProfile;
  entry: CharacterLedgerEntry;
}

export interface PurchaseError {
  ok: false;
  error: string;
}

/** Validate and apply a catalog shop purchase (auto-equips wearable/scene/companion slots). */
export function applyItemPurchase(
  profile: CharacterProfile,
  itemId: string,
  nowMs: number,
  autoEquip = true
): PurchaseResult | PurchaseError {
  const item = getCatalogItem(itemId);
  if (!item) return { ok: false, error: `Unknown item: ${itemId}` };
  if (item.acquisition !== "shop" || typeof item.priceGold !== "number") {
    return { ok: false, error: `${item.name} is not available in the shop` };
  }
  if (profile.ownedItemIds.includes(item.id)) {
    return { ok: false, error: `You already own ${item.name}` };
  }
  const currentLevel = levelProgressFromXp(profile.totalXp).level;
  if (item.minLevel && currentLevel < item.minLevel) {
    return { ok: false, error: `Requires Level ${item.minLevel}` };
  }
  if (profile.gold < item.priceGold) {
    return {
      ok: false,
      error: `Not enough Gold (${item.priceGold} G required, ${profile.gold} G available)`,
    };
  }

  const nextEquipped =
    autoEquip && isEquipSlot(item.slot)
      ? { ...profile.equipped, [item.slot]: item.id }
      : profile.equipped;
  const nextTitleId =
    autoEquip && item.slot === "title" ? item.id : profile.titleId;

  const nextProfile: CharacterProfile = {
    ...profile,
    gold: profile.gold - item.priceGold,
    ownedItemIds: [...profile.ownedItemIds, item.id],
    equipped: nextEquipped,
    titleId: nextTitleId,
    updatedAt: nowMs,
  };

  const entry: CharacterLedgerEntry = {
    id: `local_shop_${item.id}_${nowMs}`,
    idempotencyKey: shopPurchaseKey(item.id),
    eventType: "shop_purchase",
    sourceId: item.id,
    xpDelta: 0,
    goldDelta: -item.priceGold,
    itemId: item.id,
    metadata: { itemName: item.name },
    createdAt: nowMs,
  };

  return { ok: true, profile: nextProfile, entry };
}

export interface RedeemResult {
  ok: true;
  profile: CharacterProfile;
  reward: CustomReward;
  entry: CharacterLedgerEntry;
}

export interface RedeemError {
  ok: false;
  error: string;
}

/** Validate and apply redeeming a user-defined real-life reward. */
export function applyCustomRewardRedeem(
  profile: CharacterProfile,
  reward: CustomReward,
  nowMs: number
): RedeemResult | RedeemError {
  if (reward.archived) {
    return { ok: false, error: "This reward has been archived" };
  }
  if (profile.gold < reward.costGold) {
    return {
      ok: false,
      error: `Not enough Gold (${reward.costGold} G required, ${profile.gold} G available)`,
    };
  }

  const nextCount = reward.redeemCount + 1;
  const nextProfile: CharacterProfile = {
    ...profile,
    gold: profile.gold - reward.costGold,
    updatedAt: nowMs,
  };
  const nextReward: CustomReward = {
    ...reward,
    redeemCount: nextCount,
    updatedAt: nowMs,
  };
  const entry: CharacterLedgerEntry = {
    id: `local_redeem_${reward.id}_${nextCount}_${nowMs}`,
    idempotencyKey: customRewardRedeemKey(reward.id, nextCount),
    eventType: "custom_reward_redeem",
    sourceId: reward.id,
    xpDelta: 0,
    goldDelta: -reward.costGold,
    itemId: null,
    metadata: { title: reward.title },
    createdAt: nowMs,
  };

  return { ok: true, profile: nextProfile, reward: nextReward, entry };
}
