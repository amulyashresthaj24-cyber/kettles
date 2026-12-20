import { describe, expect, it } from "vitest";
import {
  applyCustomRewardRedeem,
  applyIdempotentAward,
  applyItemPurchase,
  calculateSessionReward,
  calculateTaskReward,
  createDefaultCharacterProfile,
  customRewardRedeemKey,
  DAILY_SESSION_MAX_BLOCKS,
  DAILY_TASK_FULL_CAP,
  DAILY_TASK_HALF_CAP,
  getDropPool,
  MANUAL_SESSION_WEIGHT,
  MIN_SESSION_REWARD_SECONDS,
  rollLootDrop,
  SESSION_ESTIMATE_BONUS_GOLD,
  SESSION_ESTIMATE_BONUS_XP,
  SESSION_GOLD_PER_BLOCK,
  SESSION_XP_PER_BLOCK,
  sessionRewardKey,
  shopPurchaseKey,
  taskRewardKey,
} from "./index";
import type { CustomReward } from "./types";

describe("RPG task reward calculations", () => {
  it("scales rewards by task urgency, estimate, and streak", () => {
    const low = calculateTaskReward({
      taskId: "t-low",
      urgency: "low",
      streakDays: 0,
      tasksRewardedToday: 0,
      ownedItemIds: [],
    });
    const normal = calculateTaskReward({
      taskId: "t-normal",
      urgency: "normal",
      streakDays: 0,
      tasksRewardedToday: 0,
      ownedItemIds: [],
    });
    const high = calculateTaskReward({
      taskId: "t-high",
      urgency: "high",
      streakDays: 0,
      tasksRewardedToday: 0,
      ownedItemIds: [],
    });
    const urgent = calculateTaskReward({
      taskId: "t-urgent",
      urgency: "urgent",
      streakDays: 0,
      tasksRewardedToday: 0,
      ownedItemIds: [],
    });

    expect(low).toMatchObject({ idempotencyKey: "task:t-low", xpDelta: 15, goldDelta: 8 });
    expect(normal).toMatchObject({ idempotencyKey: "task:t-normal", xpDelta: 25, goldDelta: 14 });
    expect(high).toMatchObject({ idempotencyKey: "task:t-high", xpDelta: 40, goldDelta: 22 });
    expect(urgent).toMatchObject({ idempotencyKey: "task:t-urgent", xpDelta: 55, goldDelta: 30 });

    // Estimate bonus: 60m -> 1 + 2 * 0.15 = 1.3x; 300m capped at 1.6x
    const est60 = calculateTaskReward({
      taskId: "t-est60",
      urgency: "normal",
      estimateMinutes: 60,
      streakDays: 0,
      tasksRewardedToday: 0,
      ownedItemIds: [],
    });
    expect(est60.xpDelta).toBe(Math.round(25 * 1.3));
    expect(est60.goldDelta).toBe(Math.round(14 * 1.3));

    const est300 = calculateTaskReward({
      taskId: "t-est300",
      urgency: "normal",
      estimateMinutes: 300,
      streakDays: 0,
      tasksRewardedToday: 0,
      ownedItemIds: [],
    });
    expect(est300.xpDelta).toBe(Math.round(25 * 1.6));
    expect(est300.goldDelta).toBe(Math.round(14 * 1.6));

    // 30-day streak -> 1.4x multiplier
    const streak30 = calculateTaskReward({
      taskId: "t-streak",
      urgency: "normal",
      streakDays: 30,
      tasksRewardedToday: 0,
      ownedItemIds: [],
    });
    expect(streak30.xpDelta).toBe(Math.round(25 * 1.4));
    expect(streak30.goldDelta).toBe(Math.round(14 * 1.4));
  });

  it("enforces daily anti-farm diminishing returns and hard cap on tasks", () => {
    const full = calculateTaskReward({
      taskId: "t-15",
      urgency: "normal",
      streakDays: 0,
      tasksRewardedToday: DAILY_TASK_FULL_CAP - 1,
      ownedItemIds: [],
    });
    expect(full.dailyCapTier).toBe("full");
    expect(full.xpDelta).toBe(25);
    expect(full.goldDelta).toBe(14);

    const half = calculateTaskReward({
      taskId: "t-16",
      urgency: "normal",
      streakDays: 0,
      tasksRewardedToday: DAILY_TASK_FULL_CAP,
      ownedItemIds: [],
    });
    expect(half.dailyCapTier).toBe("half");
    expect(half.xpDelta).toBe(Math.round(25 * 0.5));
    expect(half.goldDelta).toBe(Math.round(14 * 0.5));

    const capped = calculateTaskReward({
      taskId: "t-31",
      urgency: "urgent",
      streakDays: 30,
      tasksRewardedToday: DAILY_TASK_HALF_CAP,
      ownedItemIds: [],
    });
    expect(capped.dailyCapTier).toBe("capped");
    expect(capped.xpDelta).toBe(0);
    expect(capped.goldDelta).toBe(0);
    expect(capped.droppedItemId).toBeNull();
  });
});

describe("RPG session reward calculations", () => {
  it("awards zero for sessions under 5 minutes", () => {
    const tooShort = calculateSessionReward({
      sessionId: "s-short",
      durationSeconds: MIN_SESSION_REWARD_SECONDS - 1,
      isManual: false,
      streakDays: 14,
      focusBlocksRewardedToday: 0,
      ownedItemIds: [],
    });

    expect(tooShort.xpDelta).toBe(0);
    expect(tooShort.goldDelta).toBe(0);
    expect(tooShort.blocksAwarded).toBe(0);
    expect(tooShort.droppedItemId).toBeNull();
  });

  it("awards proportional XP/Gold per 15-minute block and estimate bonus", () => {
    // 30 minutes = 2 blocks -> 24 XP, 12 Gold
    const thirtyMin = calculateSessionReward({
      sessionId: "s-30m",
      durationSeconds: 30 * 60,
      isManual: false,
      streakDays: 0,
      focusBlocksRewardedToday: 0,
      ownedItemIds: [],
    });
    expect(thirtyMin).toMatchObject({
      idempotencyKey: "session:s-30m",
      eventType: "session_confirm",
      xpDelta: 2 * SESSION_XP_PER_BLOCK,
      goldDelta: 2 * SESSION_GOLD_PER_BLOCK,
      blocksAwarded: 2,
      estimateBonusApplied: false,
      dailyCapTier: "full",
    });

    // Meeting >= 80% of 30m estimate adds +15 XP, +8 Gold on top of completed 15m blocks
    const withEstimateBonus = calculateSessionReward({
      sessionId: "s-est",
      durationSeconds: 25 * 60, // 1 full 15m block + 83.3% of 30m estimate
      estimateMinutes: 30,
      isManual: false,
      streakDays: 0,
      focusBlocksRewardedToday: 0,
      ownedItemIds: [],
    });
    expect(withEstimateBonus.estimateBonusApplied).toBe(true);
    expect(withEstimateBonus.xpDelta).toBe(SESSION_XP_PER_BLOCK + SESSION_ESTIMATE_BONUS_XP);
    expect(withEstimateBonus.goldDelta).toBe(SESSION_GOLD_PER_BLOCK + SESSION_ESTIMATE_BONUS_GOLD);
  });

  it("weights manual sessions at 50% of live focus sessions", () => {
    const live = calculateSessionReward({
      sessionId: "s-live-60",
      durationSeconds: 60 * 60,
      isManual: false,
      streakDays: 0,
      focusBlocksRewardedToday: 0,
      ownedItemIds: [],
    });
    const manual = calculateSessionReward({
      sessionId: "s-manual-60",
      durationSeconds: 60 * 60,
      isManual: true,
      streakDays: 0,
      focusBlocksRewardedToday: 0,
      ownedItemIds: [],
    });

    expect(manual.eventType).toBe("manual_session");
    expect(manual.xpDelta).toBe(Math.round(4 * SESSION_XP_PER_BLOCK * MANUAL_SESSION_WEIGHT));
    expect(manual.goldDelta).toBe(Math.round(4 * SESSION_GOLD_PER_BLOCK * MANUAL_SESSION_WEIGHT));
    expect(manual.xpDelta).toBe(live.xpDelta / 2);
  });

  it("enforces the 8-hour (32-block) daily cap on focus sessions", () => {
    const partialCap = calculateSessionReward({
      sessionId: "s-cap-partial",
      durationSeconds: 60 * 60, // 4 blocks requested
      isManual: false,
      streakDays: 0,
      focusBlocksRewardedToday: DAILY_SESSION_MAX_BLOCKS - 1, // only 1 block left
      ownedItemIds: [],
    });
    expect(partialCap.blocksAwarded).toBe(1);
    expect(partialCap.xpDelta).toBe(SESSION_XP_PER_BLOCK);
    expect(partialCap.goldDelta).toBe(SESSION_GOLD_PER_BLOCK);
    expect(partialCap.dailyCapTier).toBe("capped");

    const fullyCapped = calculateSessionReward({
      sessionId: "s-cap-full",
      durationSeconds: 60 * 60,
      isManual: false,
      streakDays: 0,
      focusBlocksRewardedToday: DAILY_SESSION_MAX_BLOCKS,
      ownedItemIds: [],
    });
    expect(fullyCapped.blocksAwarded).toBe(0);
    expect(fullyCapped.xpDelta).toBe(0);
    expect(fullyCapped.goldDelta).toBe(0);
    expect(fullyCapped.dailyCapTier).toBe("capped");
  });
});

describe("Deterministic loot drops", () => {
  it("produces deterministic results for the same idempotency key and never drops owned items", () => {
    const dropPool = getDropPool();
    expect(dropPool.length).toBeGreaterThan(0);

    // Same key always yields same result
    const first = rollLootDrop("task:deterministic-seed-42", 0.25, [], 20);
    const second = rollLootDrop("task:deterministic-seed-42", 0.25, [], 20);
    expect(first).toBe(second);

    // Across many seeds, drops occur and none are already owned
    const drops = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const hit = rollLootDrop(`task:seed-${i}`, 0.22, [], 15);
      if (hit) drops.add(hit);
    }
    expect(drops.size).toBeGreaterThan(0);

    // Owning every drop-pool item guarantees null
    const allDropIds = dropPool.map((i) => i.id);
    for (let i = 0; i < 50; i++) {
      expect(rollLootDrop(`task:seed-${i}`, 0.9, allDropIds, 50)).toBeNull();
    }
  });
});

describe("Idempotent anti-farm ledger & positive-only guards", () => {
  it("rejects duplicate idempotency keys (e.g. task done -> todo -> done)", () => {
    const profile = createDefaultCharacterProfile("Tester");
    const keys = new Set<string>();
    const key = taskRewardKey("task-abc");

    const first = applyIdempotentAward(
      profile,
      keys,
      {
        idempotencyKey: key,
        eventType: "task_complete",
        sourceId: "task-abc",
        label: "Completed: Ship M1",
        xpDelta: 40,
        goldDelta: 22,
        activeDate: "2026-12-19",
      },
      1_700_000_000_000
    );

    expect(first.applied).toBe(true);
    expect(first.profile.totalXp).toBe(40);
    expect(first.profile.gold).toBe(22);
    expect(first.profile.streakDays).toBe(1);
    expect(first.toast).not.toBeNull();

    keys.add(key);

    // Replaying the same task key must do nothing
    const duplicate = applyIdempotentAward(
      first.profile,
      keys,
      {
        idempotencyKey: key,
        eventType: "task_complete",
        sourceId: "task-abc",
        label: "Completed: Ship M1",
        xpDelta: 40,
        goldDelta: 22,
        activeDate: "2026-12-19",
      },
      1_700_000_060_000
    );

    expect(duplicate.applied).toBe(false);
    expect(duplicate.profile).toEqual(first.profile);
    expect(duplicate.entries).toEqual([]);
    expect(duplicate.toast).toBeNull();
  });

  it("never applies negative XP or Gold rewards and grants multi-level bonus Gold", () => {
    const profile = createDefaultCharacterProfile("Tester");
    const keys = new Set<string>();

    const negativeAttempt = applyIdempotentAward(
      profile,
      keys,
      {
        idempotencyKey: sessionRewardKey("sess-neg"),
        eventType: "session_confirm",
        sourceId: "sess-neg",
        label: "Negative test",
        xpDelta: -50,
        goldDelta: -20,
        activeDate: "2026-12-19",
      },
      1_700_000_000_000
    );
    expect(negativeAttempt.applied).toBe(false);
    expect(negativeAttempt.profile.totalXp).toBe(0);
    expect(negativeAttempt.profile.gold).toBe(0);

    // Jump from Level 1 to Level 3 (requires 100 + 160 = 260 XP): awards level 2 (+25g) + level 3 (+25g) = +50g
    const bigLevelUp = applyIdempotentAward(
      profile,
      keys,
      {
        idempotencyKey: sessionRewardKey("sess-big"),
        eventType: "session_confirm",
        sourceId: "sess-big",
        label: "Deep work marathon",
        xpDelta: 270,
        goldDelta: 30,
        activeDate: "2026-12-19",
      },
      1_700_000_000_000
    );

    expect(bigLevelUp.applied).toBe(true);
    expect(bigLevelUp.leveledUp).toBe(true);
    expect(bigLevelUp.newLevel).toBe(3);
    expect(bigLevelUp.levelBonusGold).toBe(50);
    expect(bigLevelUp.profile.gold).toBe(30 + 50);
    expect(bigLevelUp.profile.lifetimeGold).toBe(30 + 50);
    expect(bigLevelUp.entries.some((e) => e.eventType === "level_up_bonus")).toBe(true);
  });

  it("handles shop purchases, minLevel gates, and custom reward redemptions safely", () => {
    const profile = {
      ...createDefaultCharacterProfile("Shopper"),
      gold: 200,
      lifetimeGold: 200,
    };

    // Valid shop purchase (`head_cap`, 35G) + auto-equip
    const bought = applyItemPurchase(profile, "head_cap", 1_700_000_000_000, true);
    expect(bought.ok).toBe(true);
    if (!bought.ok) return;
    expect(bought.profile.gold).toBe(200 - 35);
    expect(bought.profile.ownedItemIds).toContain("head_cap");
    expect(bought.profile.equipped.headwear).toBe("head_cap");
    expect(bought.entry.idempotencyKey).toBe(shopPurchaseKey("head_cap"));
    expect(bought.entry.goldDelta).toBe(-35);

    // Buying the same item again fails
    const dupBuy = applyItemPurchase(bought.profile, "head_cap", 1_700_000_001_000);
    expect(dupBuy.ok).toBe(false);

    // Buying a drop-only item fails
    const dropBuy = applyItemPurchase(bought.profile, "drop_compass", 1_700_000_002_000);
    expect(dropBuy.ok).toBe(false);

    // Buying a level-gated item while Level 1 fails
    const levelLocked = applyItemPurchase(bought.profile, "bg_observatory", 1_700_000_003_000);
    expect(levelLocked.ok).toBe(false);

    // Buying an item costing more than remaining gold fails
    const poorProfile = { ...bought.profile, gold: 10 };
    const tooExpensive = applyItemPurchase(poorProfile, "comp_wisp", 1_700_000_004_000);
    expect(tooExpensive.ok).toBe(false);

    // Custom reward redemption
    const reward: CustomReward = {
      id: "rew-coffee",
      title: "Specialty iced coffee",
      costGold: 60,
      icon: "Coffee",
      redeemCount: 0,
      archived: false,
      createdAt: 1_700_000_000_000,
    };

    const redeem1 = applyCustomRewardRedeem(bought.profile, reward, 1_700_000_010_000);
    expect(redeem1.ok).toBe(true);
    if (!redeem1.ok) return;
    expect(redeem1.profile.gold).toBe(165 - 60);
    expect(redeem1.reward.redeemCount).toBe(1);
    expect(redeem1.entry.idempotencyKey).toBe(customRewardRedeemKey("rew-coffee", 1));

    // Archived custom reward cannot be redeemed
    const archivedRedeem = applyCustomRewardRedeem(
      redeem1.profile,
      { ...redeem1.reward, archived: true },
      1_700_000_020_000
    );
    expect(archivedRedeem.ok).toBe(false);
  });
});
