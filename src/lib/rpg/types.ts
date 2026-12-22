/**
 * Pure TypeScript domain types for Kettles Game Mode (side mode).
 *
 * Positive-only RPG design: XP, Levels, Gold, forgiving Streaks (with grace
 * tokens), Attributes, Wardrobe/Shop items, Collectibles, and Custom Rewards.
 * No HP loss, no missed-task penalties, no guilt mechanics.
 */

import type { Urgency } from "../types";
import type { appearanceOptions, WardrobeStyle } from "@/../supabase/functions/_shared/character-catalog";

export type Archetype = "artisan" | "architect" | "alchemist" | "ranger";

export type AttributeKey = "focus" | "craft" | "momentum" | "consistency";

export type ItemSlot =
  | "background"
  | "backAccessory"
  | "bottoms"
  | "shoes"
  | "topOutfit"
  | "eyewear"
  | "headwear"
  | "heldItem"
  | "companion"
  | "petSkin"
  | "collectible"
  | "title";

export type EquipSlot =
  | "background"
  | "backAccessory"
  | "bottoms"
  | "shoes"
  | "topOutfit"
  | "eyewear"
  | "headwear"
  | "heldItem"
  | "companion"
  | "petSkin";

export type ItemRarity = "common" | "uncommon" | "rare" | "epic";

export type ItemAcquisition = "starter" | "shop" | "drop" | "milestone";

export interface CatalogItem {
  id: string;
  name: string;
  description: string;
  slot: ItemSlot;
  rarity: ItemRarity;
  acquisition: ItemAcquisition;
  priceGold?: number;
  minLevel?: number;
  setId?: string;
  statBonus?: Partial<Record<AttributeKey, number>>;
  /** Maps a petSkin item to a mascot preset key recognized by `public/pet/pet.js`. */
  mascotPresetId?: string;
}

export type SkinTone = typeof appearanceOptions.skinTone[number];
export type HairStyle = typeof appearanceOptions.hairStyle[number];
export type HairColor = typeof appearanceOptions.hairColor[number];
export type Expression = typeof appearanceOptions.expression[number];

export interface CharacterAppearance {
  style?: WardrobeStyle | null;
  skinTone: SkinTone;
  hairStyle: HairStyle;
  hairColor: HairColor;
  expression: Expression;
}

export interface EquippedLoadout {
  background: string;
  backAccessory: string;
  bottoms: string;
  shoes: string;
  topOutfit: string;
  eyewear: string;
  headwear: string;
  heldItem: string;
  companion: string;
  petSkin: string;
}

export interface CharacterProfile {
  displayName: string;
  archetype: Archetype;
  titleId: string;
  totalXp: number;
  gold: number;
  lifetimeGold: number;
  streakDays: number;
  longestStreakDays: number;
  /** Local `YYYY-MM-DD` of the last qualifying reward event, or null if none yet. */
  lastActiveDate: string | null;
  /** 0..2 forgiving rest-day tokens earned every 7 streak days. */
  streakGraceTokens: number;
  appearance: CharacterAppearance;
  equipped: EquippedLoadout;
  ownedItemIds: string[];
  unlockedMilestoneIds: string[];
  updatedAt?: number;
}

export type CharacterLedgerEventType =
  | "task_complete"
  | "session_confirm"
  | "manual_session"
  | "level_up_bonus"
  | "milestone_claim"
  | "loot_drop"
  | "shop_purchase"
  | "custom_reward_redeem";

export interface CharacterLedgerEntry {
  id: string;
  idempotencyKey: string;
  eventType: CharacterLedgerEventType;
  sourceId?: string | null;
  xpDelta: number;
  goldDelta: number;
  itemId?: string | null;
  metadata?: Record<string, unknown>;
  createdAt: number;
}

export interface CustomReward {
  id: string;
  title: string;
  notes?: string;
  costGold: number;
  icon: string;
  redeemCount: number;
  archived: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export interface RewardToastPayload {
  id: string;
  idempotencyKey: string;
  label: string;
  xpDelta: number;
  goldDelta: number;
  leveledUp: boolean;
  newLevel?: number;
  levelBonusGold?: number;
  droppedItemId?: string | null;
  droppedItemName?: string | null;
}

export interface LevelProgress {
  level: number;
  currentXp: number;
  nextXp: number;
  progressRatio: number;
}

export interface StreakUpdate {
  streakDays: number;
  longestStreakDays: number;
  lastActiveDate: string;
  streakGraceTokens: number;
  graceTokenUsed: boolean;
  graceTokenEarned: boolean;
}

export interface AttributeTotals {
  base: Record<AttributeKey, number>;
  gear: Record<AttributeKey, number>;
  total: Record<AttributeKey, number>;
}

export interface TaskRewardInput {
  taskId: string;
  urgency: Urgency;
  estimateMinutes?: number;
  streakDays: number;
  /** Number of tasks already rewarded on the same local calendar day (before this one). */
  tasksRewardedToday: number;
  ownedItemIds: readonly string[];
  momentumAttribute?: number;
}

export interface SessionRewardInput {
  sessionId: string;
  durationSeconds: number;
  estimateMinutes?: number;
  isManual?: boolean;
  streakDays: number;
  /** Number of 15-minute focus blocks already rewarded on the same local calendar day. */
  focusBlocksRewardedToday: number;
  ownedItemIds: readonly string[];
  momentumAttribute?: number;
}

export interface ComputedReward {
  idempotencyKey: string;
  eventType: "task_complete" | "session_confirm" | "manual_session";
  sourceId: string;
  xpDelta: number;
  goldDelta: number;
  droppedItemId: string | null;
  blocksAwarded?: number;
  estimateBonusApplied?: boolean;
  dailyCapTier?: "full" | "half" | "capped";
}

export interface AwardRequest {
  idempotencyKey: string;
  eventType: "task_complete" | "session_confirm" | "manual_session" | "milestone_claim";
  sourceId?: string | null;
  label: string;
  xpDelta: number;
  goldDelta: number;
  droppedItemId?: string | null;
  /** Local `YYYY-MM-DD` for streak progression. */
  activeDate: string;
  metadata?: Record<string, unknown>;
}

export interface AwardOutcome {
  applied: boolean;
  profile: CharacterProfile;
  entries: CharacterLedgerEntry[];
  leveledUp: boolean;
  newLevel: number;
  levelBonusGold: number;
  toast: RewardToastPayload | null;
}

export interface CharacterProfileUpdatePatch {
  displayName?: string;
  archetype?: Archetype;
  titleId?: string;
  appearance?: Partial<CharacterAppearance>;
  equipped?: Partial<EquippedLoadout>;
}

export interface CustomRewardCreateInput {
  title: string;
  notes?: string;
  costGold: number;
  icon?: string;
}

export interface CustomRewardUpdatePatch {
  title?: string;
  notes?: string | null;
  costGold?: number;
  icon?: string;
  archived?: boolean;
}

export interface CharacterBootstrapPayload {
  profile: CharacterProfile;
  ledger: CharacterLedgerEntry[];
  customRewards: CustomReward[];
  awardedKeys: string[];
}

export interface CharacterAwardApiRequest {
  idempotencyKey: string;
  eventType: "task_complete" | "session_confirm" | "manual_session" | "milestone_claim";
  sourceId?: string | null;
  xpDelta: number;
  goldDelta: number;
  itemId?: string | null;
  activeDate: string;
  levelBonusGold?: number;
  streakDays?: number;
  longestStreakDays?: number;
  streakGraceTokens?: number;
  metadata?: Record<string, unknown>;
}

export interface CharacterAwardApiResponse {
  applied: boolean;
  profile: CharacterProfile;
  entry?: CharacterLedgerEntry | null;
}

export interface CharacterPurchaseApiResponse {
  profile: CharacterProfile;
  entry: CharacterLedgerEntry;
}

export interface CharacterRedeemApiResponse {
  profile: CharacterProfile;
  reward: CustomReward;
  entry: CharacterLedgerEntry;
}
