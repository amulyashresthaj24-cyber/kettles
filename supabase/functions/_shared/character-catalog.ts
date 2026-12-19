/**
 * Server-side character catalog allowlist & validation helpers for
 * `supabase/functions/character/index.ts`.
 *
 * Pure TypeScript (no Deno URL imports) so Vitest runs parity checks against
 * `src/lib/rpg/catalog.ts` directly.
 */

export type ServerItemSlot =
  | "background"
  | "backAccessory"
  | "bottoms"
  | "topOutfit"
  | "eyewear"
  | "headwear"
  | "heldItem"
  | "companion"
  | "petSkin"
  | "collectible"
  | "title";

export type ServerEquipSlot =
  | "background"
  | "backAccessory"
  | "bottoms"
  | "topOutfit"
  | "eyewear"
  | "headwear"
  | "heldItem"
  | "companion"
  | "petSkin";

export interface ServerCatalogEntry {
  id: string;
  name: string;
  slot: ServerItemSlot;
  acquisition: "starter" | "shop" | "drop" | "milestone";
  priceGold?: number;
  minLevel?: number;
}

export const SERVER_CHARACTER_CATALOG: readonly ServerCatalogEntry[] = [
  // Titles
  { id: "title_apprentice", name: "Apprentice", slot: "title", acquisition: "starter" },
  { id: "title_deep_diver", name: "Deep Diver", slot: "title", acquisition: "starter" },
  { id: "title_timekeeper", name: "Timekeeper", slot: "title", acquisition: "shop", priceGold: 45 },
  { id: "title_kettle_keeper", name: "Kettle Keeper", slot: "title", acquisition: "shop", priceGold: 120, minLevel: 5 },

  // Backgrounds
  { id: "bg_studio", name: "Studio Grid", slot: "background", acquisition: "starter" },
  { id: "bg_desk", name: "Morning Desk", slot: "background", acquisition: "starter" },
  { id: "bg_cafe", name: "Cozy Cafe", slot: "background", acquisition: "shop", priceGold: 55 },
  { id: "bg_observatory", name: "Night Observatory", slot: "background", acquisition: "shop", priceGold: 110, minLevel: 2 },
  { id: "bg_loft", name: "Botanical Loft", slot: "background", acquisition: "shop", priceGold: 130, minLevel: 2 },

  // Tops / Outfits
  { id: "top_hoodie", name: "Focus Hoodie", slot: "topOutfit", acquisition: "starter" },
  { id: "top_sweater", name: "Ribbed Crewneck", slot: "topOutfit", acquisition: "starter" },
  { id: "top_apron", name: "Artisan Apron", slot: "topOutfit", acquisition: "shop", priceGold: 45 },
  { id: "top_jacket", name: "Studio Jacket", slot: "topOutfit", acquisition: "shop", priceGold: 65 },
  { id: "top_coat", name: "Alchemist Coat", slot: "topOutfit", acquisition: "shop", priceGold: 120, minLevel: 2 },
  { id: "top_tunic", name: "Ranger Tunic", slot: "topOutfit", acquisition: "shop", priceGold: 105 },

  // Bottoms
  { id: "bot_trousers", name: "Slate Trousers", slot: "bottoms", acquisition: "starter" },
  { id: "bot_shorts", name: "Studio Shorts", slot: "bottoms", acquisition: "starter" },
  { id: "bot_overalls", name: "Workshop Overalls", slot: "bottoms", acquisition: "shop", priceGold: 50 },
  { id: "bot_pleated", name: "Tailored Skirt", slot: "bottoms", acquisition: "shop", priceGold: 45 },

  // Headwear
  { id: "head_none", name: "No Headwear", slot: "headwear", acquisition: "starter" },
  { id: "head_beanie", name: "Knit Beanie", slot: "headwear", acquisition: "starter" },
  { id: "head_cap", name: "Minimal Cap", slot: "headwear", acquisition: "shop", priceGold: 35 },
  { id: "head_headphones", name: "Studio Headphones", slot: "headwear", acquisition: "shop", priceGold: 85 },
  { id: "head_wizard", name: "Pointed Scholar Hat", slot: "headwear", acquisition: "shop", priceGold: 115, minLevel: 2 },
  { id: "head_crown", name: "Brass Crown", slot: "headwear", acquisition: "shop", priceGold: 220, minLevel: 3 },

  // Eyewear
  { id: "eye_none", name: "No Eyewear", slot: "eyewear", acquisition: "starter" },
  { id: "eye_round", name: "Round Specs", slot: "eyewear", acquisition: "starter" },
  { id: "eye_frames", name: "Studio Frames", slot: "eyewear", acquisition: "shop", priceGold: 40 },
  { id: "eye_visor", name: "Focus Visor", slot: "eyewear", acquisition: "shop", priceGold: 95 },
  { id: "eye_monocle", name: "Brass Monocle", slot: "eyewear", acquisition: "shop", priceGold: 90 },

  // Back Accessories
  { id: "back_none", name: "No Back Gear", slot: "backAccessory", acquisition: "starter" },
  { id: "back_pack", name: "Canvas Backpack", slot: "backAccessory", acquisition: "shop", priceGold: 55 },
  { id: "back_cape", name: "Explorer Cape", slot: "backAccessory", acquisition: "shop", priceGold: 110, minLevel: 2 },
  { id: "back_steam", name: "Kettle Steam Pack", slot: "backAccessory", acquisition: "shop", priceGold: 175, minLevel: 3 },

  // Held Items
  { id: "held_none", name: "Empty Hands", slot: "heldItem", acquisition: "starter" },
  { id: "held_mug", name: "Studio Mug", slot: "heldItem", acquisition: "starter" },
  { id: "held_laptop", name: "Field Laptop", slot: "heldItem", acquisition: "shop", priceGold: 60 },
  { id: "held_kettle", name: "Brass Kettle", slot: "heldItem", acquisition: "shop", priceGold: 95 },
  { id: "held_lantern", name: "Night Lantern", slot: "heldItem", acquisition: "shop", priceGold: 85 },

  // Companions
  { id: "comp_kettle", name: "Classic Kettle", slot: "companion", acquisition: "starter" },
  { id: "comp_cat", name: "Tuxedo Pixel Cat", slot: "companion", acquisition: "shop", priceGold: 75 },
  { id: "comp_wisp", name: "Steam Spirit", slot: "companion", acquisition: "shop", priceGold: 120 },

  // Desktop Pet Skins
  { id: "skin_kettle_v2", name: "Stock Kettle (v2)", slot: "petSkin", acquisition: "starter" },
  { id: "skin_female_v2", name: "Studio Companion (v2)", slot: "petSkin", acquisition: "starter" },
  { id: "skin_analog_cat_everywhere", name: "Tuxedo Cat Everywhere", slot: "petSkin", acquisition: "shop", priceGold: 140, minLevel: 2 },
  { id: "skin_brass_kettle", name: "Brass Heritage Kettle", slot: "petSkin", acquisition: "shop", priceGold: 240, minLevel: 3 },

  // Rare Collectibles (Drops)
  { id: "drop_whistle", name: "Copper Whistle", slot: "collectible", acquisition: "drop" },
  { id: "drop_compass", name: "Zero-Drift Compass", slot: "collectible", acquisition: "drop" },
  { id: "drop_espresso", name: "Midnight Espresso Token", slot: "collectible", acquisition: "drop" },
  { id: "drop_keycap", name: "Artisan Brass Keycap", slot: "collectible", acquisition: "drop" },
  { id: "drop_hourglass", name: "Ledger Hourglass", slot: "collectible", acquisition: "drop" },
];

export const SERVER_CATALOG_BY_ID = new Map<string, ServerCatalogEntry>(
  SERVER_CHARACTER_CATALOG.map((item) => [item.id, item])
);

export const SERVER_STARTER_ITEM_IDS = SERVER_CHARACTER_CATALOG
  .filter((i) => i.acquisition === "starter")
  .map((i) => i.id);

export const SERVER_EQUIP_SLOTS: readonly ServerEquipSlot[] = [
  "background",
  "backAccessory",
  "bottoms",
  "topOutfit",
  "eyewear",
  "headwear",
  "heldItem",
  "companion",
  "petSkin",
];

export const SERVER_DEFAULT_APPEARANCE = {
  skinTone: "warm",
  hairStyle: "swept",
  hairColor: "espresso",
  expression: "calm",
} as const;

export const SERVER_DEFAULT_EQUIPPED: Record<ServerEquipSlot, string> = {
  background: "bg_studio",
  backAccessory: "back_none",
  bottoms: "bot_trousers",
  topOutfit: "top_hoodie",
  eyewear: "eye_round",
  headwear: "head_none",
  heldItem: "held_mug",
  companion: "comp_kettle",
  petSkin: "skin_kettle_v2",
};

export const VALID_ARCHETYPES = new Set(["artisan", "architect", "alchemist", "ranger"]);
export const VALID_SKIN_TONES = new Set(["fair", "warm", "tan", "umber", "deep"]);
export const VALID_HAIR_STYLES = new Set(["crop", "swept", "curly", "bob", "bun", "spiky"]);
export const VALID_HAIR_COLORS = new Set(["ink", "espresso", "copper", "sand", "cobalt"]);
export const VALID_EXPRESSIONS = new Set(["calm", "focused", "cheerful", "determined"]);
export const VALID_AWARD_EVENT_TYPES = new Set([
  "task_complete",
  "session_confirm",
  "manual_session",
  "milestone_claim",
]);

/** Max single-event XP/Gold accepted by POST /character/award (defense-in-depth cap). */
export const MAX_SINGLE_AWARD_XP = 1_000;
export const MAX_SINGLE_AWARD_GOLD = 500;
export const MAX_SINGLE_LEVEL_BONUS_GOLD = 500;

export function serverXpForNextLevel(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  return Math.round(100 + (safe - 1) * 45 + Math.pow(safe - 1, 1.5) * 15);
}

export function serverLevelFromXp(totalXp: number): number {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (remaining >= serverXpForNextLevel(level)) {
    remaining -= serverXpForNextLevel(level);
    level += 1;
  }
  return level;
}

export function validateServerEquippedPatch(
  patch: Record<string, unknown>,
  ownedItemIds: readonly string[]
): string | null {
  const owned = new Set([...SERVER_STARTER_ITEM_IDS, ...ownedItemIds]);
  for (const [slot, itemId] of Object.entries(patch)) {
    if (!(SERVER_EQUIP_SLOTS as readonly string[]).includes(slot)) {
      return `Invalid equip slot: ${slot}`;
    }
    if (typeof itemId !== "string" || !itemId) {
      return `Invalid item ID for slot ${slot}`;
    }
    const entry = SERVER_CATALOG_BY_ID.get(itemId);
    if (!entry) return `Invalid item ID: ${itemId}`;
    if (entry.slot !== slot) return `Invalid item ${itemId} for slot ${slot}`;
    if (!owned.has(itemId)) return `Invalid equip: item ${itemId} is not owned`;
  }
  return null;
}
