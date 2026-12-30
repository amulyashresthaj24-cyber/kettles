/**
 * Server-side Game Mode reward math. Mirrors `src/lib/rpg/rewards.ts` so
 * POST /character/award can ignore client-supplied XP and Gold.
 *
 * Pure TypeScript so Vitest can check parity with the client calculators.
 */

import { SERVER_CATALOG_BY_ID, SERVER_CHARACTER_CATALOG, serverLevelFromXp } from './character-catalog.ts';

export const TASK_REWARD_TABLE: Record<string, { xp: number; gold: number; dropChance: number }> = {
  low: { xp: 15, gold: 8, dropChance: 0.08 },
  normal: { xp: 25, gold: 14, dropChance: 0.14 },
  high: { xp: 40, gold: 22, dropChance: 0.22 },
  urgent: { xp: 55, gold: 30, dropChance: 0.3 },
};

export const DAILY_TASK_FULL_CAP = 15;
export const DAILY_TASK_HALF_CAP = 30;
export const MIN_SESSION_REWARD_SECONDS = 300;
export const SESSION_BLOCK_SECONDS = 900;
export const SESSION_XP_PER_BLOCK = 12;
export const SESSION_GOLD_PER_BLOCK = 6;
export const SESSION_ESTIMATE_BONUS_XP = 15;
export const SESSION_ESTIMATE_BONUS_GOLD = 8;
export const SESSION_ESTIMATE_MIN_MINUTES = 15;
export const SESSION_ESTIMATE_COMPLETION_RATIO = 0.8;
export const DAILY_SESSION_MAX_BLOCKS = 32;
export const MANUAL_SESSION_WEIGHT = 0.5;

const DROP_POOL = SERVER_CHARACTER_CATALOG.filter((item) => item.acquisition === 'drop').map(
  (item) => item.id
);

export function hashKey(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function streakMultiplier(streakDays: number): number {
  const days = Math.max(0, Math.floor(Number.isFinite(streakDays) ? streakDays : 0));
  if (days >= 30) return 1.4;
  if (days >= 14) return 1.3;
  if (days >= 7) return 1.2;
  if (days >= 3) return 1.1;
  return 1.0;
}

export function levelUpBonusGold(newLevel: number): number {
  const safeLevel = Math.max(2, Math.floor(newLevel));
  return 25 + Math.floor(safeLevel / 5) * 5;
}

export function levelUpGoldBetween(oldLevel: number, newLevel: number): number {
  if (newLevel <= oldLevel) return 0;
  let total = 0;
  for (let lvl = Math.max(2, oldLevel + 1); lvl <= newLevel; lvl += 1) {
    total += levelUpBonusGold(lvl);
  }
  return total;
}

export function rollLootDrop(
  idempotencyKey: string,
  baseDropChance: number,
  ownedItemIds: readonly string[],
  momentumAttribute = 0
): string | null {
  if (baseDropChance <= 0) return null;
  const owned = new Set(ownedItemIds);
  const available = DROP_POOL.filter((id) => !owned.has(id));
  if (available.length === 0) return null;

  const momentumBonus = Math.min(0.1, Math.max(0, momentumAttribute) * 0.005);
  const effectiveChance = Math.min(0.95, baseDropChance + momentumBonus);
  const roll = (hashKey(idempotencyKey) % 10000) / 10000;
  if (roll >= effectiveChance) return null;

  const pickIndex = hashKey(`${idempotencyKey}:pick`) % available.length;
  return available[pickIndex];
}

export function calculateTaskReward(input: {
  taskId: string;
  urgency: string;
  estimateMinutes?: number;
  streakDays: number;
  tasksRewardedToday: number;
  ownedItemIds: readonly string[];
  momentumAttribute?: number;
}): { xpDelta: number; goldDelta: number; droppedItemId: string | null; blocksAwarded: number } {
  const key = `task:${input.taskId}`;
  const base = TASK_REWARD_TABLE[input.urgency] ?? TASK_REWARD_TABLE.normal;
  const rewardedSoFar = Math.max(0, Math.floor(input.tasksRewardedToday));

  let capMultiplier = 1;
  if (rewardedSoFar >= DAILY_TASK_HALF_CAP) capMultiplier = 0;
  else if (rewardedSoFar >= DAILY_TASK_FULL_CAP) capMultiplier = 0.5;

  if (capMultiplier === 0) {
    return { xpDelta: 0, goldDelta: 0, droppedItemId: null, blocksAwarded: 0 };
  }

  const estimateMinutes = Math.max(0, input.estimateMinutes ?? 0);
  const estimateBonusMultiplier = 1 + Math.min(0.6, Math.floor(estimateMinutes / 30) * 0.15);
  const strMult = streakMultiplier(input.streakDays);

  return {
    xpDelta: Math.max(0, Math.round(base.xp * estimateBonusMultiplier * strMult * capMultiplier)),
    goldDelta: Math.max(0, Math.round(base.gold * estimateBonusMultiplier * strMult * capMultiplier)),
    droppedItemId: rollLootDrop(
      key,
      base.dropChance * capMultiplier,
      input.ownedItemIds,
      input.momentumAttribute ?? 0
    ),
    blocksAwarded: 0,
  };
}

export function calculateSessionReward(input: {
  sessionId: string;
  durationSeconds: number;
  estimateMinutes?: number;
  isManual: boolean;
  streakDays: number;
  focusBlocksRewardedToday: number;
  ownedItemIds: readonly string[];
  momentumAttribute?: number;
}): { xpDelta: number; goldDelta: number; droppedItemId: string | null; blocksAwarded: number } {
  const key = `session:${input.sessionId}`;
  const durationSeconds = Math.max(0, Math.floor(input.durationSeconds));

  if (durationSeconds < MIN_SESSION_REWARD_SECONDS) {
    return { xpDelta: 0, goldDelta: 0, droppedItemId: null, blocksAwarded: 0 };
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
    return { xpDelta: 0, goldDelta: 0, droppedItemId: null, blocksAwarded: 0 };
  }

  const weight = input.isManual ? MANUAL_SESSION_WEIGHT : 1;
  const strMult = streakMultiplier(input.streakDays);
  const rawXp =
    blocksAwarded * SESSION_XP_PER_BLOCK + (estimateBonusApplied ? SESSION_ESTIMATE_BONUS_XP : 0);
  const rawGold =
    blocksAwarded * SESSION_GOLD_PER_BLOCK + (estimateBonusApplied ? SESSION_ESTIMATE_BONUS_GOLD : 0);
  const baseDropChance =
    durationSeconds >= 3000 ? 0.28 : durationSeconds >= 1500 ? 0.18 : 0;

  return {
    xpDelta: Math.max(0, Math.round(rawXp * weight * strMult)),
    goldDelta: Math.max(0, Math.round(rawGold * weight * strMult)),
    droppedItemId: rollLootDrop(
      key,
      baseDropChance * weight,
      input.ownedItemIds,
      input.momentumAttribute ?? 0
    ),
    blocksAwarded,
  };
}

export function levelBonusForAward(totalXp: number, xpDelta: number): number {
  const before = serverLevelFromXp(totalXp);
  const after = serverLevelFromXp(totalXp + Math.max(0, xpDelta));
  return levelUpGoldBetween(before, after);
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDateKeyToUtcDay(dateKey: string): number | null {
  const match = DATE_KEY_RE.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return Math.floor(ms / 86_400_000);
}

export function advanceStreak(
  current: {
    streakDays: number;
    longestStreakDays: number;
    lastActiveDate: string | null;
    streakGraceTokens: number;
  },
  activeDate: string
): {
  streakDays: number;
  longestStreakDays: number;
  lastActiveDate: string | null;
  streakGraceTokens: number;
} {
  const todayDay = parseDateKeyToUtcDay(activeDate);
  const prevDay = current.lastActiveDate ? parseDateKeyToUtcDay(current.lastActiveDate) : null;
  const clampedTokens = Math.max(0, Math.min(2, current.streakGraceTokens));

  if (todayDay === null) {
    return {
      streakDays: Math.max(0, current.streakDays),
      longestStreakDays: Math.max(0, current.longestStreakDays),
      lastActiveDate: current.lastActiveDate ?? activeDate,
      streakGraceTokens: clampedTokens,
    };
  }

  if (prevDay === null) {
    return {
      streakDays: 1,
      longestStreakDays: Math.max(1, current.longestStreakDays),
      lastActiveDate: activeDate,
      streakGraceTokens: clampedTokens,
    };
  }

  const gap = todayDay - prevDay;
  if (gap <= 0) {
    return {
      streakDays: Math.max(1, current.streakDays),
      longestStreakDays: Math.max(1, current.longestStreakDays, current.streakDays),
      lastActiveDate: current.lastActiveDate ?? activeDate,
      streakGraceTokens: clampedTokens,
    };
  }

  let nextStreak: number;
  let nextTokens = clampedTokens;
  if (gap === 1) {
    nextStreak = Math.max(1, current.streakDays) + 1;
  } else if (gap === 2 && nextTokens > 0) {
    nextTokens -= 1;
    nextStreak = Math.max(1, current.streakDays) + 1;
  } else {
    nextStreak = 1;
  }

  if (nextStreak > 0 && nextStreak % 7 === 0 && nextTokens < 2) {
    nextTokens += 1;
  }

  return {
    streakDays: nextStreak,
    longestStreakDays: Math.max(current.longestStreakDays, nextStreak),
    lastActiveDate: activeDate,
    streakGraceTokens: nextTokens,
  };
}

/**
 * Momentum used for drop chance. Matches the client: streak base, equipped
 * gear, and the Alchemist affinity. Gear is not capped after the streak base.
 */
export function momentumAttributeForAward(input: {
  streakDays: number;
  archetype?: string | null;
  equipped?: Record<string, unknown> | null;
}): number {
  let momentum = Math.min(20, 2 + Math.max(0, Number.isFinite(input.streakDays) ? input.streakDays : 0));
  const equipped = input.equipped && typeof input.equipped === 'object' ? input.equipped : {};
  for (const itemId of Object.values(equipped)) {
    if (typeof itemId !== 'string') continue;
    momentum += SERVER_CATALOG_BY_ID.get(itemId)?.momentumBonus ?? 0;
  }
  if (input.archetype === 'alchemist') momentum += 1;
  return momentum;
}

function dataOf(row: { data?: unknown }): Record<string, unknown> {
  return row.data && typeof row.data === 'object' && !Array.isArray(row.data)
    ? (row.data as Record<string, unknown>)
    : {};
}

/** Column `ended_at`, then JSONB `endedAt` for rows written before the column. */
export function awardSessionEndedAt(row: { ended_at?: unknown; data?: unknown }): number | null {
  if (typeof row.ended_at === 'string' && row.ended_at) {
    const ms = Date.parse(row.ended_at);
    if (!Number.isNaN(ms)) return ms;
  }
  const ended = dataOf(row).endedAt;
  if (typeof ended === 'number' && Number.isFinite(ended)) return ended;
  if (typeof ended === 'string' && ended) {
    const ms = Date.parse(ended);
    if (!Number.isNaN(ms)) return ms;
  }
  return null;
}

/** Same confirmed rule as the owner report, including JSONB-only end times. */
export function isAwardableConfirmedSession(row: { ended_at?: unknown; data?: unknown }): boolean {
  if (awardSessionEndedAt(row) == null) return false;
  const data = dataOf(row);
  if (data.isDraft === true) return false;
  const state = data.state;
  return state == null || state === 'confirmed';
}

/** Local calendar dates can sit one day off UTC. Anything farther is rejected. */
export function isPlausibleActiveDate(activeDate: string, now = new Date()): boolean {
  const day = parseDateKeyToUtcDay(activeDate);
  if (day === null) return false;
  const utcToday = Math.floor(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86_400_000
  );
  return Math.abs(day - utcToday) <= 1;
}

function utcDayFromMs(ms: number): number {
  const date = new Date(ms);
  return Math.floor(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) / 86_400_000);
}

/**
 * A retry can land days after the award. Accept the original day when it
 * matches the finished task or session, and still reject a date that is
 * neither near today nor near that source.
 */
export function isAwardActiveDate(
  activeDate: string,
  sourceMs: number | null,
  now = new Date()
): boolean {
  const day = parseDateKeyToUtcDay(activeDate);
  if (day === null) return false;
  const utcToday = Math.floor(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86_400_000
  );
  if (day > utcToday + 1) return false;
  if (Math.abs(day - utcToday) <= 1) return true;
  if (sourceMs == null || !Number.isFinite(sourceMs)) return false;
  return Math.abs(day - utcDayFromMs(sourceMs)) <= 1;
}

function rowData(row: { data?: unknown }): Record<string, unknown> {
  return row.data && typeof row.data === 'object' && !Array.isArray(row.data)
    ? (row.data as Record<string, unknown>)
    : {};
}

function timestampMs(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value) {
    const numeric = /^\d+$/.test(value.trim()) ? Number(value) : Date.parse(value);
    return Number.isFinite(numeric) ? numeric : null;
  }
  return null;
}

/** When the task was marked done. */
export function awardTaskCompletedAt(row: { completed_at?: unknown; data?: unknown }): number | null {
  return timestampMs(row.completed_at) ?? timestampMs(rowData(row).completedAt);
}

/** Confirm or log time. A session can end on the day before it is banked. */
export function awardSessionActiveAt(row: {
  updated_at?: unknown;
  ended_at?: unknown;
  data?: unknown;
}): number | null {
  const data = rowData(row);
  return timestampMs(data.updatedAt) ?? timestampMs(row.updated_at) ?? awardSessionEndedAt(row);
}
