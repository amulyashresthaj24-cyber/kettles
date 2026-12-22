/**
 * Declarative item catalog, archetypes, titles, and starter defaults for
 * Kettles Game Mode.
 *
 * Pure module — zero React, DOM, or store imports.
 * Keep pricing/slot/minLevel definitions in exact sync with
 * `supabase/functions/_shared/character-catalog.ts` (asserted by catalog-sync.test.ts).
 */

import { studioWardrobe } from "@/../supabase/functions/_shared/character-catalog";
export { appearanceOptions } from "@/../supabase/functions/_shared/character-catalog";

import type {
  Archetype,
  AttributeKey,
  CatalogItem,
  CharacterAppearance,
  CharacterProfile,
  EquipSlot,
  EquippedLoadout,
} from "./types";

export const ARCHETYPES: Record<
  Archetype,
  { label: string; affinity: AttributeKey; blurb: string }
> = {
  artisan: {
    label: "Artisan",
    affinity: "craft",
    blurb: "+1 Craft affinity — thrives on shipping crisp deliverables.",
  },
  architect: {
    label: "Architect",
    affinity: "focus",
    blurb: "+1 Focus affinity — built for long, uninterrupted deep work.",
  },
  alchemist: {
    label: "Alchemist",
    affinity: "momentum",
    blurb: "+1 Momentum affinity — turns streaks into rare collectible drops.",
  },
  ranger: {
    label: "Ranger",
    affinity: "consistency",
    blurb: "+1 Consistency affinity — steady daily progress without burnout.",
  },
};

export const CHARACTER_CATALOG: readonly CatalogItem[] = [
  // Titles
  {
    id: "title_apprentice",
    name: "Apprentice",
    description: "Starting title for every Kettles Game Mode profile.",
    slot: "title",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "title_deep_diver",
    name: "Deep Diver",
    description: "Earned by settling into focused work sessions.",
    slot: "title",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "title_timekeeper",
    name: "Timekeeper",
    description: "Unlocked for reliable, honest time tracking.",
    slot: "title",
    rarity: "uncommon",
    acquisition: "shop",
    priceGold: 45,
  },
  {
    id: "title_kettle_keeper",
    name: "Kettle Keeper",
    description: "Distinguished guild title for seasoned makers.",
    slot: "title",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 120,
    minLevel: 5,
  },

  // Backgrounds
  {
    id: "bg_studio",
    name: "Studio Grid",
    description: "Clean architectural workbench grid.",
    slot: "background",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "bg_desk",
    name: "Morning Desk",
    description: "Warm daylight window frame.",
    slot: "background",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "bg_cafe",
    name: "Cozy Cafe",
    description: "Quiet corner table with window slats.",
    slot: "background",
    rarity: "uncommon",
    acquisition: "shop",
    priceGold: 55,
    statBonus: { focus: 1 },
  },
  {
    id: "bg_observatory",
    name: "Night Observatory",
    description: "Calm dome skylight with distant stars.",
    slot: "background",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 110,
    minLevel: 2,
    statBonus: { focus: 2, momentum: 1 },
  },
  {
    id: "bg_loft",
    name: "Botanical Loft",
    description: "Sunlit shelf framed by studio plants.",
    slot: "background",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 130,
    minLevel: 2,
    statBonus: { consistency: 2 },
  },

  // Tops / Outfits
  {
    id: "top_hoodie",
    name: "Focus Hoodie",
    description: "Everyday dark pullover built for long sprints.",
    slot: "topOutfit",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "top_sweater",
    name: "Ribbed Crewneck",
    description: "Clean studio knit with contrast collar.",
    slot: "topOutfit",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "top_apron",
    name: "Artisan Apron",
    description: "Canvas workshop apron with tool pocket.",
    slot: "topOutfit",
    rarity: "uncommon",
    acquisition: "shop",
    priceGold: 45,
    statBonus: { craft: 2 },
  },
  {
    id: "top_jacket",
    name: "Studio Jacket",
    description: "Structured chore jacket with brass buttons.",
    slot: "topOutfit",
    rarity: "uncommon",
    acquisition: "shop",
    priceGold: 65,
    statBonus: { focus: 1, craft: 1 },
  },
  {
    id: "top_coat",
    name: "Alchemist Coat",
    description: "Trimmed longline coat with lapel clasp.",
    slot: "topOutfit",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 120,
    minLevel: 2,
    statBonus: { momentum: 2, focus: 1 },
  },
  {
    id: "top_tunic",
    name: "Ranger Tunic",
    description: "Layered travel tunic with shoulder strap.",
    slot: "topOutfit",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 105,
    statBonus: { consistency: 2, craft: 1 },
  },

  // Bottoms
  {
    id: "bot_trousers",
    name: "Slate Trousers",
    description: "Minimal tapered work trousers.",
    slot: "bottoms",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "bot_shorts",
    name: "Studio Shorts",
    description: "Relaxed warm-weather desk wear.",
    slot: "bottoms",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "bot_overalls",
    name: "Workshop Overalls",
    description: "Utility overalls with reinforced knees.",
    slot: "bottoms",
    rarity: "uncommon",
    acquisition: "shop",
    priceGold: 50,
    statBonus: { craft: 1, consistency: 1 },
  },
  {
    id: "bot_pleated",
    name: "Tailored Skirt",
    description: "Structured pleated studio silhouette.",
    slot: "bottoms",
    rarity: "uncommon",
    acquisition: "shop",
    priceGold: 45,
    statBonus: { momentum: 1 },
  },

  // Headwear
  {
    id: "head_none",
    name: "No Headwear",
    description: "Show full hair style unobstructed.",
    slot: "headwear",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "head_beanie",
    name: "Knit Beanie",
    description: "Folded cuff studio beanie.",
    slot: "headwear",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "head_cap",
    name: "Minimal Cap",
    description: "Low-profile unstructured brim cap.",
    slot: "headwear",
    rarity: "uncommon",
    acquisition: "shop",
    priceGold: 35,
    statBonus: { momentum: 1 },
  },
  {
    id: "head_headphones",
    name: "Studio Headphones",
    description: "Over-ear focus cans for deep work blocks.",
    slot: "headwear",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 85,
    statBonus: { focus: 3 },
  },
  {
    id: "head_wizard",
    name: "Pointed Scholar Hat",
    description: "Classic RPG hat with subtle band.",
    slot: "headwear",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 115,
    minLevel: 2,
    statBonus: { focus: 2, momentum: 2 },
  },
  {
    id: "head_crown",
    name: "Brass Crown",
    description: "Three-peak guild crown for top focus runs.",
    slot: "headwear",
    rarity: "epic",
    acquisition: "shop",
    priceGold: 220,
    minLevel: 3,
    statBonus: { craft: 2, focus: 2, consistency: 2 },
  },

  // Eyewear
  {
    id: "eye_none",
    name: "No Eyewear",
    description: "Clear unobstructed look.",
    slot: "eyewear",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "eye_round",
    name: "Round Specs",
    description: "Thin circular wireframe glasses.",
    slot: "eyewear",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "eye_frames",
    name: "Studio Frames",
    description: "Bold architectural rectangular frames.",
    slot: "eyewear",
    rarity: "uncommon",
    acquisition: "shop",
    priceGold: 40,
    statBonus: { craft: 1 },
  },
  {
    id: "eye_visor",
    name: "Focus Visor",
    description: "Tinted horizon visor for zero distraction.",
    slot: "eyewear",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 95,
    statBonus: { focus: 2, momentum: 1 },
  },
  {
    id: "eye_monocle",
    name: "Brass Monocle",
    description: "Precision inspection lens for code reviews.",
    slot: "eyewear",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 90,
    statBonus: { craft: 2 },
  },

  // Back Accessories
  {
    id: "back_none",
    name: "No Back Gear",
    description: "Clean minimalist silhouette.",
    slot: "backAccessory",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "back_pack",
    name: "Canvas Backpack",
    description: "Compact field pack with top straps.",
    slot: "backAccessory",
    rarity: "uncommon",
    acquisition: "shop",
    priceGold: 55,
    statBonus: { consistency: 2 },
  },
  {
    id: "back_cape",
    name: "Explorer Cape",
    description: "Draped cloak for shipping major milestones.",
    slot: "backAccessory",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 110,
    minLevel: 2,
    statBonus: { momentum: 3 },
  },
  {
    id: "back_steam",
    name: "Kettle Steam Pack",
    description: "Signature dual-vent brass booster.",
    slot: "backAccessory",
    rarity: "epic",
    acquisition: "shop",
    priceGold: 175,
    minLevel: 3,
    statBonus: { focus: 2, momentum: 2 },
  },

  // Held Items
  {
    id: "held_none",
    name: "Empty Hands",
    description: "Relaxed resting stance.",
    slot: "heldItem",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "held_mug",
    name: "Studio Mug",
    description: "Warm ceramic cup for morning standup.",
    slot: "heldItem",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "held_laptop",
    name: "Field Laptop",
    description: "Slim aluminum deck with indicator LED.",
    slot: "heldItem",
    rarity: "uncommon",
    acquisition: "shop",
    priceGold: 60,
    statBonus: { craft: 2 },
  },
  {
    id: "held_kettle",
    name: "Brass Kettle",
    description: "Signature Kettles pour-over relic.",
    slot: "heldItem",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 95,
    statBonus: { focus: 2, consistency: 1 },
  },
  {
    id: "held_lantern",
    name: "Night Lantern",
    description: "Steady warm lamp for late focus sessions.",
    slot: "heldItem",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 85,
    statBonus: { momentum: 2 },
  },

  // Companions (In-App Stage)
  {
    id: "comp_kettle",
    name: "Classic Kettle",
    description: "Your signature perched studio kettle companion.",
    slot: "companion",
    rarity: "common",
    acquisition: "starter",
  },
  {
    id: "comp_cat",
    name: "Tuxedo Pixel Cat",
    description: "The Analog display cat brought to your character stage.",
    slot: "companion",
    rarity: "uncommon",
    acquisition: "shop",
    priceGold: 75,
    statBonus: { consistency: 2 },
  },
  {
    id: "comp_wisp",
    name: "Steam Spirit",
    description: "Calm hovering orb that glows during deep focus.",
    slot: "companion",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 120,
    statBonus: { focus: 2, momentum: 1 },
  },

  ...studioWardrobe,
  // Desktop Pet Skins (Hybrid link to public/pet/pet.js)
  {
    id: "skin_kettle_v2",
    name: "Stock Kettle (v2)",
    description: "Default 8x11 cursor-tracking desktop overlay mascot.",
    slot: "petSkin",
    rarity: "common",
    acquisition: "starter",
    mascotPresetId: "kettle",
  },
  {
    id: "skin_female_v2",
    name: "Studio Companion (v2)",
    description: "Stock companion atlas with 16-angle look grid.",
    slot: "petSkin",
    rarity: "common",
    acquisition: "starter",
    mascotPresetId: "female",
  },
  {
    id: "skin_analog_cat_everywhere",
    name: "Tuxedo Cat Everywhere",
    description: "Unlocks the Analog Tuxedo Cat skin in standard Dark/Light modes.",
    slot: "petSkin",
    rarity: "rare",
    acquisition: "shop",
    priceGold: 140,
    minLevel: 2,
    mascotPresetId: "analog_cat",
  },
  {
    id: "skin_brass_kettle",
    name: "Brass Heritage Kettle",
    description: "Special Game Mode desktop skin unlocked for dedicated timers.",
    slot: "petSkin",
    rarity: "epic",
    acquisition: "shop",
    priceGold: 240,
    minLevel: 3,
    mascotPresetId: "brass_kettle",
  },

  // Rare Collectibles (Loot Drops Only)
  {
    id: "drop_whistle",
    name: "Copper Whistle",
    description: "Dropped after a clean focus block. Marks calm transitions.",
    slot: "collectible",
    rarity: "uncommon",
    acquisition: "drop",
  },
  {
    id: "drop_compass",
    name: "Zero-Drift Compass",
    description: "Keeps estimates honest on long client sprints.",
    slot: "collectible",
    rarity: "rare",
    acquisition: "drop",
  },
  {
    id: "drop_espresso",
    name: "Midnight Espresso Token",
    description: "Rare token for shipping an urgent deliverable.",
    slot: "collectible",
    rarity: "rare",
    acquisition: "drop",
  },
  {
    id: "drop_keycap",
    name: "Artisan Brass Keycap",
    description: "Milled keepsake for sustained craft momentum.",
    slot: "collectible",
    rarity: "epic",
    acquisition: "drop",
  },
  {
    id: "drop_hourglass",
    name: "Ledger Hourglass",
    description: "Mythic relic proving every billed minute was real.",
    slot: "collectible",
    rarity: "epic",
    acquisition: "drop",
  },
];

const CATALOG_BY_ID = new Map<string, CatalogItem>(
  CHARACTER_CATALOG.map((item) => [item.id, item])
);

export const DEFAULT_APPEARANCE: CharacterAppearance = {
  skinTone: "warm",
  hairStyle: "swept",
  hairColor: "espresso",
  expression: "calm",
};

export const DEFAULT_EQUIPPED: EquippedLoadout = {
  background: "bg_studio",
  backAccessory: "back_none",
  bottoms: "bot_trousers",
  shoes: "shoe_court",
  topOutfit: "top_studio",
  eyewear: "eye_round",
  headwear: "head_none",
  heldItem: "held_book",
  companion: "comp_kettle",
  petSkin: "skin_kettle_v2",
};

export const EQUIP_SLOTS: readonly EquipSlot[] = [
  "background",
  "backAccessory",
  "bottoms",
  "shoes",
  "topOutfit",
  "eyewear",
  "headwear",
  "heldItem",
  "companion",
  "petSkin",
];

export function getCatalogItem(id: string): CatalogItem | undefined {
  return CATALOG_BY_ID.get(id);
}

export function isStarterItem(id: string): boolean {
  return CATALOG_BY_ID.get(id)?.acquisition === "starter";
}

export function getStarterItemIds(): string[] {
  return CHARACTER_CATALOG.filter((i) => i.acquisition === "starter").map((i) => i.id);
}

export function getDropPool(): CatalogItem[] {
  return CHARACTER_CATALOG.filter((i) => i.acquisition === "drop");
}

export function isEquipSlot(slot: string): slot is EquipSlot {
  return (EQUIP_SLOTS as readonly string[]).includes(slot);
}

/**
 * Validate a partial equipped loadout update against owned/starter inventory
 * and slot compatibility. Returns a human-readable error string or `null`.
 */
export function validateEquippedPatch(
  patch: Partial<EquippedLoadout>,
  ownedItemIds: readonly string[]
): string | null {
  const owned = new Set([...getStarterItemIds(), ...ownedItemIds]);
  for (const [slot, itemId] of Object.entries(patch)) {
    if (!isEquipSlot(slot)) return `Unknown equip slot: ${slot}`;
    if (typeof itemId !== "string" || !itemId) return `Invalid item id for slot ${slot}`;
    const item = getCatalogItem(itemId);
    if (!item) return `Unknown catalog item: ${itemId}`;
    if (item.slot !== slot) return `Item ${itemId} does not belong to slot ${slot}`;
    if (!owned.has(itemId)) return `Item ${itemId} is not owned`;
  }
  return null;
}

export function createDefaultCharacterProfile(displayName = "Focus Explorer"): CharacterProfile {
  return {
    displayName: displayName.trim() || "Focus Explorer",
    archetype: "artisan",
    titleId: "title_apprentice",
    totalXp: 0,
    gold: 0,
    lifetimeGold: 0,
    streakDays: 0,
    longestStreakDays: 0,
    lastActiveDate: null,
    streakGraceTokens: 0,
    appearance: { ...DEFAULT_APPEARANCE },
    equipped: { ...DEFAULT_EQUIPPED },
    ownedItemIds: getStarterItemIds(),
    unlockedMilestoneIds: [],
  };
}
