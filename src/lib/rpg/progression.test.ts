import { describe, expect, it } from "vitest";
import {
  advanceStreak,
  computeAttributes,
  DEFAULT_EQUIPPED,
  levelProgressFromXp,
  levelUpBonusGold,
  levelUpGoldBetween,
  localDateKeyFromMs,
  streakMultiplier,
  xpForNextLevel,
} from "./index";

describe("RPG progression math", () => {
  it("computes the level XP curve monotonically", () => {
    expect(xpForNextLevel(1)).toBe(100);
    expect(xpForNextLevel(2)).toBe(160); // 100 + 45*1 + 15*1
    expect(xpForNextLevel(3)).toBe(Math.round(100 + 90 + Math.pow(2, 1.5) * 15));
    expect(xpForNextLevel(10)).toBeGreaterThan(xpForNextLevel(5));

    // Floor clamping for invalid levels
    expect(xpForNextLevel(0)).toBe(100);
    expect(xpForNextLevel(-5)).toBe(100);
  });

  it("derives level, current-level XP, and multi-level jumps accurately", () => {
    expect(levelProgressFromXp(0)).toEqual({
      level: 1,
      currentXp: 0,
      nextXp: 100,
      progressRatio: 0,
    });

    expect(levelProgressFromXp(-50)).toEqual({
      level: 1,
      currentXp: 0,
      nextXp: 100,
      progressRatio: 0,
    });

    expect(levelProgressFromXp(99)).toMatchObject({
      level: 1,
      currentXp: 99,
      nextXp: 100,
    });

    expect(levelProgressFromXp(100)).toMatchObject({
      level: 2,
      currentXp: 0,
      nextXp: xpForNextLevel(2),
    });

    // Level 1 (100) + Level 2 (160) = 260 -> 275 XP is Level 3 with 15 XP into Level 3
    expect(levelProgressFromXp(275)).toMatchObject({
      level: 3,
      currentXp: 15,
      nextXp: xpForNextLevel(3),
    });
  });

  it("computes level-up Gold bonuses cleanly across single and multi-level jumps", () => {
    expect(levelUpBonusGold(2)).toBe(25);
    expect(levelUpBonusGold(5)).toBe(30);
    expect(levelUpBonusGold(10)).toBe(35);

    expect(levelUpGoldBetween(1, 1)).toBe(0);
    expect(levelUpGoldBetween(3, 2)).toBe(0);
    expect(levelUpGoldBetween(1, 2)).toBe(25);
    expect(levelUpGoldBetween(1, 5)).toBe(25 + 25 + 25 + 30);
  });

  it("applies capped streak multipliers", () => {
    expect(streakMultiplier(0)).toBe(1.0);
    expect(streakMultiplier(1)).toBe(1.0);
    expect(streakMultiplier(2)).toBe(1.0);
    expect(streakMultiplier(3)).toBe(1.1);
    expect(streakMultiplier(6)).toBe(1.1);
    expect(streakMultiplier(7)).toBe(1.2);
    expect(streakMultiplier(14)).toBe(1.3);
    expect(streakMultiplier(30)).toBe(1.4);
    expect(streakMultiplier(365)).toBe(1.4);
  });

  it("advances forgiving streaks with rest-day grace tokens and no guilt penalties", () => {
    // First ever active day
    expect(
      advanceStreak(
        {
          streakDays: 0,
          longestStreakDays: 0,
          streakGraceTokens: 0,
          lastActiveDate: null,
        },
        "2026-12-01"
      )
    ).toEqual({
      streakDays: 1,
      longestStreakDays: 1,
      streakGraceTokens: 0,
      lastActiveDate: "2026-12-01",
      graceTokenUsed: false,
      graceTokenEarned: false,
    });

    // Same calendar day is a no-op
    expect(
      advanceStreak(
        {
          streakDays: 4,
          longestStreakDays: 8,
          streakGraceTokens: 1,
          lastActiveDate: "2026-12-05",
        },
        "2026-12-05"
      )
    ).toMatchObject({
      streakDays: 4,
      longestStreakDays: 8,
      streakGraceTokens: 1,
      lastActiveDate: "2026-12-05",
    });

    // Out-of-order past date never regresses streak
    expect(
      advanceStreak(
        {
          streakDays: 4,
          longestStreakDays: 8,
          streakGraceTokens: 1,
          lastActiveDate: "2026-12-05",
        },
        "2026-12-03"
      )
    ).toMatchObject({
      streakDays: 4,
      lastActiveDate: "2026-12-05",
    });

    // Hitting 7-day milestone earns 1 rest-day grace token (max 2)
    expect(
      advanceStreak(
        {
          streakDays: 6,
          longestStreakDays: 6,
          streakGraceTokens: 0,
          lastActiveDate: "2026-12-06",
        },
        "2026-12-07"
      )
    ).toEqual({
      streakDays: 7,
      longestStreakDays: 7,
      streakGraceTokens: 1,
      lastActiveDate: "2026-12-07",
      graceTokenUsed: false,
      graceTokenEarned: true,
    });

    // Missing exactly 1 rest day consumes 1 grace token and preserves the streak
    expect(
      advanceStreak(
        {
          streakDays: 7,
          longestStreakDays: 7,
          streakGraceTokens: 1,
          lastActiveDate: "2026-12-07",
        },
        "2026-12-09"
      )
    ).toEqual({
      streakDays: 8,
      longestStreakDays: 8,
      streakGraceTokens: 0,
      lastActiveDate: "2026-12-09",
      graceTokenUsed: true,
      graceTokenEarned: false,
    });

    // Missing 1 day with 0 grace tokens gently restarts at 1 (longestStreak preserved)
    expect(
      advanceStreak(
        {
          streakDays: 5,
          longestStreakDays: 12,
          streakGraceTokens: 0,
          lastActiveDate: "2026-12-07",
        },
        "2026-12-09"
      )
    ).toEqual({
      streakDays: 1,
      longestStreakDays: 12,
      streakGraceTokens: 0,
      lastActiveDate: "2026-12-09",
      graceTokenUsed: false,
      graceTokenEarned: false,
    });

    // Multi-day break restarts at 1 while preserving existing grace tokens
    expect(
      advanceStreak(
        {
          streakDays: 14,
          longestStreakDays: 14,
          streakGraceTokens: 2,
          lastActiveDate: "2026-12-01",
        },
        "2026-12-10"
      )
    ).toEqual({
      streakDays: 1,
      longestStreakDays: 14,
      streakGraceTokens: 2,
      lastActiveDate: "2026-12-10",
      graceTokenUsed: false,
      graceTokenEarned: false,
    });
  });

  it("formats local calendar date keys cleanly with explicit timezone offsets", () => {
    // 2026-12-19T10:30:00Z with UTC+0 offset -> 2026-12-19
    expect(localDateKeyFromMs(Date.UTC(2026, 11, 19, 10, 30, 0), 0)).toBe("2026-12-19");
    // 2026-12-19T22:00:00Z in Asia/Katmandu (UTC+5:45 => offset -345) -> 2026-12-20
    expect(localDateKeyFromMs(Date.UTC(2026, 11, 19, 22, 0, 0), -345)).toBe("2026-12-20");
  });

  it("computes positive attributes from archetype affinity, equipment, and behavior", () => {
    const base = computeAttributes({
      archetype: "architect", // +1 focus affinity
      equipped: DEFAULT_EQUIPPED,
      completedTaskCount: 0,
      confirmedFocusMinutes: 0,
      streakDays: 0,
      streakGraceTokens: 0,
    });

    expect(base.base).toEqual({ focus: 3, craft: 3, momentum: 2, consistency: 3 });
    expect(base.gear.focus).toBeGreaterThanOrEqual(1);
    expect(base.total.focus).toBe(base.base.focus + base.gear.focus);

    const geared = computeAttributes({
      archetype: "architect",
      equipped: {
        ...DEFAULT_EQUIPPED,
        headwear: "head_headphones",
        heldItem: "held_kettle",
        companion: "comp_wisp",
      },
      completedTaskCount: 10, // +5 craft -> 8
      confirmedFocusMinutes: 180, // +4 focus -> 7
      streakDays: 5, // +5 momentum -> 7
      streakGraceTokens: 2, // +4 consistency
    });

    expect(geared.base).toEqual({ focus: 7, craft: 8, momentum: 7, consistency: 12 });
    expect(geared.total.focus).toBeGreaterThan(geared.base.focus);
    expect(geared.total.momentum).toBeGreaterThan(base.total.momentum);
  });
});
