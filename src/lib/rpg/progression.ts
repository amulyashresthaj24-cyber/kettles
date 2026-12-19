/**
 * Pure progression math: level curves, forgiving streaks with grace tokens,
 * and positive attribute totals.
 *
 * Zero `Date.now()`, zero store/DOM/network imports — pass explicit dates and
 * totals so every calculation is deterministic and testable in Node.
 */

import { ARCHETYPES, getCatalogItem } from "./catalog";
import type {
  Archetype,
  AttributeKey,
  AttributeTotals,
  EquippedLoadout,
  LevelProgress,
  StreakUpdate,
} from "./types";

export const MAX_STREAK_GRACE_TOKENS = 2;
export const STREAK_GRACE_EARN_INTERVAL = 7;

/**
 * XP required to advance from `level` to `level + 1`.
 * Smooth quadratic curve matching Docs/character-rpg-plan.md §4.2.
 */
export function xpForNextLevel(level: number): number {
  const safeLevel = Math.max(1, Math.floor(Number.isFinite(level) ? level : 1));
  return Math.round(100 + (safeLevel - 1) * 45 + Math.pow(safeLevel - 1, 1.5) * 15);
}

/** Resolve current level and in-level progress from monotonic cumulative XP. */
export function levelProgressFromXp(totalXp: number): LevelProgress {
  let level = 1;
  let remaining = Math.max(0, Math.floor(Number.isFinite(totalXp) ? totalXp : 0));
  while (remaining >= xpForNextLevel(level)) {
    remaining -= xpForNextLevel(level);
    level += 1;
  }
  const nextXp = xpForNextLevel(level);
  return {
    level,
    currentXp: remaining,
    nextXp,
    progressRatio: nextXp > 0 ? Math.min(1, remaining / nextXp) : 0,
  };
}

/** Gold bonus awarded when reaching `newLevel`. */
export function levelUpBonusGold(newLevel: number): number {
  const safeLevel = Math.max(2, Math.floor(newLevel));
  return 25 + Math.floor(safeLevel / 5) * 5;
}

/** Total level-up bonus Gold when advancing from `oldLevel` to `newLevel` (supports multi-level jumps). */
export function levelUpGoldBetween(oldLevel: number, newLevel: number): number {
  if (newLevel <= oldLevel) return 0;
  let total = 0;
  for (let lvl = Math.max(2, oldLevel + 1); lvl <= newLevel; lvl += 1) {
    total += levelUpBonusGold(lvl);
  }
  return total;
}

/** Multiplier applied to task & session XP/Gold from active streak length. */
export function streakMultiplier(streakDays: number): number {
  const days = Math.max(0, Math.floor(Number.isFinite(streakDays) ? streakDays : 0));
  if (days >= 30) return 1.4;
  if (days >= 14) return 1.3;
  if (days >= 7) return 1.2;
  if (days >= 3) return 1.1;
  return 1.0;
}

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseDateKeyToUtcDay(dateKey: string): number | null {
  const match = DATE_KEY_RE.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const ms = Date.UTC(year, month - 1, day);
  // Reject overflowed calendar dates like 2026-02-31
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

/** Format an epoch timestamp as local `YYYY-MM-DD` (injectable timezone offset for deterministic tests). */
export function localDateKeyFromMs(
  epochMs: number,
  tzOffsetMinutes: number = new Date(epochMs).getTimezoneOffset()
): string {
  const shifted = new Date(epochMs - tzOffsetMinutes * 60_000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Advance a user's forgiving workday streak on a qualifying reward event.
 *
 * Rules (positive-only):
 * - Same day: preserves current streak.
 * - Consecutive day (gap = 1): increments streak; earns 1 grace token on every
 *   7th consecutive day (capped at 2).
 * - Missed 1 day (gap = 2) with >=1 grace token: spends 1 grace token and
 *   continues the streak seamlessly (no penalty).
 * - Larger gap or no grace token: gently starts a fresh streak at 1.
 * - Out-of-order past date: never regresses existing streak state.
 */
export function advanceStreak(
  current: {
    streakDays: number;
    longestStreakDays: number;
    lastActiveDate: string | null;
    streakGraceTokens: number;
  },
  activeDate: string
): StreakUpdate {
  const todayDay = parseDateKeyToUtcDay(activeDate);
  const prevDay = current.lastActiveDate ? parseDateKeyToUtcDay(current.lastActiveDate) : null;
  const clampedTokens = Math.max(0, Math.min(MAX_STREAK_GRACE_TOKENS, current.streakGraceTokens));

  if (todayDay === null) {
    return {
      streakDays: Math.max(0, current.streakDays),
      longestStreakDays: Math.max(0, current.longestStreakDays),
      lastActiveDate: current.lastActiveDate ?? activeDate,
      streakGraceTokens: clampedTokens,
      graceTokenUsed: false,
      graceTokenEarned: false,
    };
  }

  // First qualifying day ever
  if (prevDay === null) {
    return {
      streakDays: 1,
      longestStreakDays: Math.max(1, current.longestStreakDays),
      lastActiveDate: activeDate,
      streakGraceTokens: clampedTokens,
      graceTokenUsed: false,
      graceTokenEarned: false,
    };
  }

  const gap = todayDay - prevDay;

  // Same day or backdated event: never double-count or regress
  if (gap <= 0) {
    return {
      streakDays: Math.max(1, current.streakDays),
      longestStreakDays: Math.max(1, current.longestStreakDays, current.streakDays),
      lastActiveDate: current.lastActiveDate ?? activeDate,
      streakGraceTokens: clampedTokens,
      graceTokenUsed: false,
      graceTokenEarned: false,
    };
  }

  let nextStreak: number;
  let nextTokens = clampedTokens;
  let graceTokenUsed = false;

  if (gap === 1) {
    nextStreak = Math.max(1, current.streakDays) + 1;
  } else if (gap === 2 && nextTokens > 0) {
    nextTokens -= 1;
    graceTokenUsed = true;
    nextStreak = Math.max(1, current.streakDays) + 1;
  } else {
    nextStreak = 1;
  }

  let graceTokenEarned = false;
  if (
    nextStreak > 0 &&
    nextStreak % STREAK_GRACE_EARN_INTERVAL === 0 &&
    nextTokens < MAX_STREAK_GRACE_TOKENS
  ) {
    nextTokens += 1;
    graceTokenEarned = true;
  }

  return {
    streakDays: nextStreak,
    longestStreakDays: Math.max(current.longestStreakDays, nextStreak),
    lastActiveDate: activeDate,
    streakGraceTokens: nextTokens,
    graceTokenUsed,
    graceTokenEarned,
  };
}

/** Compute base + equipped gear + archetype affinity attribute scores. */
export function computeAttributes(input: {
  archetype: Archetype;
  equipped: EquippedLoadout;
  completedTaskCount: number;
  confirmedFocusMinutes: number;
  streakDays: number;
  activeDaysLast30?: number;
  streakGraceTokens: number;
}): AttributeTotals {
  const activeDays = input.activeDaysLast30 ?? input.streakDays;
  const base: Record<AttributeKey, number> = {
    focus: Math.min(20, 3 + Math.floor(Math.max(0, input.confirmedFocusMinutes) / 45)),
    craft: Math.min(20, 3 + Math.floor(Math.max(0, input.completedTaskCount) / 2)),
    momentum: Math.min(20, 2 + Math.max(0, input.streakDays)),
    consistency: Math.min(
      20,
      3 + Math.max(0, activeDays) + Math.max(0, input.streakGraceTokens) * 2
    ),
  };

  const gear: Record<AttributeKey, number> = {
    focus: 0,
    craft: 0,
    momentum: 0,
    consistency: 0,
  };

  for (const itemId of Object.values(input.equipped)) {
    const item = getCatalogItem(itemId);
    if (!item?.statBonus) continue;
    for (const key of Object.keys(item.statBonus) as AttributeKey[]) {
      gear[key] += item.statBonus[key] ?? 0;
    }
  }

  const affinity = ARCHETYPES[input.archetype]?.affinity;
  if (affinity) {
    gear[affinity] += 1;
  }

  const total: Record<AttributeKey, number> = {
    focus: base.focus + gear.focus,
    craft: base.craft + gear.craft,
    momentum: base.momentum + gear.momentum,
    consistency: base.consistency + gear.consistency,
  };

  return { base, gear, total };
}
