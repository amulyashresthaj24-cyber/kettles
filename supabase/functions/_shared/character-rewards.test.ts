import { describe, expect, it } from "vitest";
import { calculateSessionReward, calculateTaskReward } from "../../../src/lib/rpg/rewards";
import { advanceStreak as clientAdvanceStreak } from "../../../src/lib/rpg/progression";
import {
  advanceStreak as serverAdvanceStreak,
  calculateSessionReward as serverSessionReward,
  calculateTaskReward as serverTaskReward,
  isAwardableConfirmedSession,
  isAwardActiveDate,
  isPlausibleActiveDate,
  levelBonusForAward,
  momentumAttributeForAward,
} from "./character-rewards";
import { computeAttributes } from "../../../src/lib/rpg/progression";
import { DEFAULT_EQUIPPED } from "../../../src/lib/rpg/catalog";

describe("character reward parity", () => {
  it("matches the client task reward for a normal completion", () => {
    const input = {
      taskId: "11111111-2222-3333-4444-555555555555",
      urgency: "normal" as const,
      estimateMinutes: 60,
      streakDays: 7,
      tasksRewardedToday: 2,
      ownedItemIds: [] as string[],
      momentumAttribute: 0,
    };
    const client = calculateTaskReward(input);
    const server = serverTaskReward(input);
    expect(server.xpDelta).toBe(client.xpDelta);
    expect(server.goldDelta).toBe(client.goldDelta);
    expect(server.droppedItemId).toBe(client.droppedItemId);
  });

  it("matches the client session reward for a confirmed focus block", () => {
    const input = {
      sessionId: "11111111-2222-3333-4444-555555555555",
      durationSeconds: 1800,
      estimateMinutes: 30,
      isManual: false,
      streakDays: 3,
      focusBlocksRewardedToday: 0,
      ownedItemIds: [] as string[],
      momentumAttribute: 0,
    };
    const client = calculateSessionReward(input);
    const server = serverSessionReward(input);
    expect(server.xpDelta).toBe(client.xpDelta);
    expect(server.goldDelta).toBe(client.goldDelta);
    expect(server.droppedItemId).toBe(client.droppedItemId);
    expect(server.blocksAwarded).toBe(client.blocksAwarded);
  });

  it("halves a manual session the same way the client does", () => {
    const input = {
      sessionId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
      durationSeconds: 1800,
      isManual: true,
      streakDays: 0,
      focusBlocksRewardedToday: 0,
      ownedItemIds: [] as string[],
    };
    expect(serverSessionReward(input).xpDelta).toBe(calculateSessionReward(input).xpDelta);
  });
});

describe("levelBonusForAward", () => {
  it("pays the level-up bonus when the award crosses a level", () => {
    expect(levelBonusForAward(90, 20)).toBeGreaterThan(0);
    expect(levelBonusForAward(0, 10)).toBe(0);
  });
});

describe("advanceStreak parity", () => {
  it("matches the client streak advance on a consecutive day", () => {
    const current = {
      streakDays: 6,
      longestStreakDays: 6,
      lastActiveDate: "2026-12-22",
      streakGraceTokens: 0,
    };
    const server = serverAdvanceStreak(current, "2026-12-23");
    const client = clientAdvanceStreak(current, "2026-12-23");
    expect(server).toMatchObject({
      streakDays: client.streakDays,
      longestStreakDays: client.longestStreakDays,
      lastActiveDate: client.lastActiveDate,
      streakGraceTokens: client.streakGraceTokens,
    });
  });
});

describe("momentumAttributeForAward", () => {
  it("matches the client momentum total, including gear and Alchemist affinity", () => {
    const equipped = {
      ...DEFAULT_EQUIPPED,
      topOutfit: "top_coat",
      backAccessory: "back_cape",
      companion: "comp_wisp",
    };
    const client = computeAttributes({
      archetype: "alchemist",
      equipped,
      completedTaskCount: 0,
      confirmedFocusMinutes: 0,
      streakDays: 5,
      streakGraceTokens: 0,
    });
    expect(
      momentumAttributeForAward({
        streakDays: 5,
        archetype: "alchemist",
        equipped,
      })
    ).toBe(client.total.momentum);
  });
});

describe("isAwardableConfirmedSession", () => {
  it("accepts a confirmed session whose end time lives only in JSONB", () => {
    expect(
      isAwardableConfirmedSession({
        ended_at: null,
        data: { endedAt: Date.UTC(2026, 11, 23, 12, 0, 0), state: "confirmed" },
      })
    ).toBe(true);
  });

  it("rejects a finished draft even when the row never stored a state", () => {
    expect(
      isAwardableConfirmedSession({
        ended_at: "2026-12-23T12:00:00.000Z",
        data: { isDraft: true },
      })
    ).toBe(false);
  });

  it("rejects a running session and a finishing session", () => {
    expect(isAwardableConfirmedSession({ ended_at: null, data: { state: "running" } })).toBe(false);
    expect(
      isAwardableConfirmedSession({
        ended_at: "2026-12-23T12:00:00.000Z",
        data: { state: "finishing" },
      })
    ).toBe(false);
  });
});

describe("isPlausibleActiveDate", () => {
  it("accepts today and rejects a date far from UTC today", () => {
    const now = new Date("2026-12-23T12:00:00.000Z");
    expect(isPlausibleActiveDate("2026-12-23", now)).toBe(true);
    expect(isPlausibleActiveDate("2026-12-22", now)).toBe(true);
    expect(isPlausibleActiveDate("2026-01-01", now)).toBe(false);
  });
});

describe("isAwardActiveDate", () => {
  it("accepts a delayed retry dated from the finished task", () => {
    const now = new Date("2026-12-23T12:00:00.000Z");
    const completedAt = Date.parse("2026-12-20T18:00:00.000Z");
    expect(isAwardActiveDate("2026-12-20", completedAt, now)).toBe(true);
    expect(isAwardActiveDate("2026-12-19", completedAt, now)).toBe(true);
    expect(isAwardActiveDate("2026-12-10", completedAt, now)).toBe(false);
    expect(isAwardActiveDate("2026-12-25", completedAt, now)).toBe(false);
  });
});
