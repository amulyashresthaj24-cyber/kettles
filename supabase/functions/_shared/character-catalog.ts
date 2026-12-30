/**
 * Server-side character catalog allowlist & validation helpers for
 * `supabase/functions/character/index.ts`.
 *
 * Pure TypeScript (no Deno URL imports) so Vitest runs parity checks against
 * `src/lib/rpg/catalog.ts` directly.
 */

// Free cosmetic additions shared by the Edge validator and the in-app wardrobe.
export const appearanceOptions = {
  skinTone: ["fair", "warm", "tan", "umber", "deep", "porcelain", "peach", "honey", "bronze", "sienna"],
  hairStyle: ["crop", "swept", "curly", "bob", "bun", "spiky", "braids", "fade", "shag", "parted", "none"],
  hairColor: ["ink", "espresso", "copper", "sand", "cobalt", "silver", "plum", "rose", "forest", "auburn"],
  expression: ["calm", "focused", "cheerful", "determined", "wink", "amazed", "sleepy", "grin", "curious", "proud", "auto"],
} as const;

// Cosmetic metadata belongs to the existing appearance JSON. Equipment IDs
// remain in the separately validated, ownership-checked equipped loadout.
export const garmentDyes = ["Original", "Cobalt", "Berry", "Pine", "Honey", "Ink"] as const;
const garmentSlots = ["top", "bottom", "shoes", "hat"] as const;
export type WardrobeStyle = {
  collection: "Men" | "Women";
  colors: Record<typeof garmentSlots[number], typeof garmentDyes[number]>;
};

export function validWardrobeStyle(value: unknown): value is WardrobeStyle {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const { collection, colors } = value as WardrobeStyle;
  return Object.keys(value).length === 2 && (collection === "Men" || collection === "Women")
    && !!colors && typeof colors === "object" && !Array.isArray(colors)
    && Object.keys(colors).length === garmentSlots.length
    && garmentSlots.every(key => garmentDyes.includes(colors[key]));
}

export const studioWardrobe = [
  { id: "top_none", name: "Base tee", slot: "topOutfit", acquisition: "starter", rarity: "common", description: "Remove the outer layer." },
  { id: "bot_none", name: "Base shorts", slot: "bottoms", acquisition: "starter", rarity: "common", description: "Remove outer bottoms." },
  { id: "shoe_none", name: "No shoes", slot: "shoes", acquisition: "starter", rarity: "common", description: "Remove footwear." },
  { id: "comp_none", name: "Solo", slot: "companion", acquisition: "starter", rarity: "common", description: "Hide companion." },
  { id: "top_studio", name: "Kettles Original", slot: "topOutfit", acquisition: "starter", rarity: "common", description: "The original cobalt overshirt and white tee." },
  { id: "bg_harbor", name: "Harbor Sunrise", slot: "background", acquisition: "starter", rarity: "common", description: "Harbor Sunrise from the studio wardrobe." },
  { id: "bg_library", name: "Makers Library", slot: "background", acquisition: "starter", rarity: "common", description: "Makers Library from the studio wardrobe." },
  { id: "bg_arcade", name: "Pocket Arcade", slot: "background", acquisition: "starter", rarity: "common", description: "Pocket Arcade from the studio wardrobe." },
  { id: "bg_garden", name: "Glasshouse", slot: "background", acquisition: "starter", rarity: "common", description: "Glasshouse from the studio wardrobe." },
  { id: "bg_ridge", name: "Alpine Ridge", slot: "background", acquisition: "starter", rarity: "common", description: "Alpine Ridge from the studio wardrobe." },
  { id: "top_varsity", name: "College Varsity", slot: "topOutfit", acquisition: "starter", rarity: "common", description: "College Varsity from the studio wardrobe." },
  { id: "top_sailor", name: "Harbor Pullover", slot: "topOutfit", acquisition: "starter", rarity: "common", description: "Harbor Pullover from the studio wardrobe." },
  { id: "top_rain", name: "Storm Shell", slot: "topOutfit", acquisition: "starter", rarity: "common", description: "Storm Shell from the studio wardrobe." },
  { id: "top_flannel", name: "Timber Flannel", slot: "topOutfit", acquisition: "starter", rarity: "common", description: "Timber Flannel from the studio wardrobe." },
  { id: "bot_cargo", name: "Field Cargos", slot: "bottoms", acquisition: "starter", rarity: "common", description: "Field Cargos from the studio wardrobe." },
  { id: "bot_jeans", name: "Indigo Denim", slot: "bottoms", acquisition: "starter", rarity: "common", description: "Indigo Denim from the studio wardrobe." },
  { id: "bot_track", name: "Racing Stripes", slot: "bottoms", acquisition: "starter", rarity: "common", description: "Racing Stripes from the studio wardrobe." },
  { id: "bot_linen", name: "Sand Linen", slot: "bottoms", acquisition: "starter", rarity: "common", description: "Sand Linen from the studio wardrobe." },
  { id: "bot_check", name: "Check Shorts", slot: "bottoms", acquisition: "starter", rarity: "common", description: "Check Shorts from the studio wardrobe." },
  { id: "bot_boots", name: "Riding Breeches", slot: "bottoms", acquisition: "starter", rarity: "common", description: "Riding Breeches from the studio wardrobe." },
  { id: "shoe_court", name: "Court Sneakers", slot: "shoes", acquisition: "starter", rarity: "common", description: "Court Sneakers from the studio wardrobe." },
  { id: "shoe_hiker", name: "Hiking Boots", slot: "shoes", acquisition: "starter", rarity: "common", description: "Hiking Boots from the studio wardrobe." },
  { id: "shoe_loafer", name: "Penny Loafers", slot: "shoes", acquisition: "starter", rarity: "common", description: "Penny Loafers from the studio wardrobe." },
  { id: "shoe_runner", name: "Road Runners", slot: "shoes", acquisition: "starter", rarity: "common", description: "Road Runners from the studio wardrobe." },
  { id: "shoe_high", name: "High Tops", slot: "shoes", acquisition: "starter", rarity: "common", description: "High Tops from the studio wardrobe." },
  { id: "shoe_slip", name: "Checker Slip-ons", slot: "shoes", acquisition: "starter", rarity: "common", description: "Checker Slip-ons from the studio wardrobe." },
  { id: "shoe_rain", name: "Rain Boots", slot: "shoes", acquisition: "starter", rarity: "common", description: "Rain Boots from the studio wardrobe." },
  { id: "shoe_oxford", name: "Saddle Shoes", slot: "shoes", acquisition: "starter", rarity: "common", description: "Saddle Shoes from the studio wardrobe." },
  { id: "shoe_skate", name: "Skate Shoes", slot: "shoes", acquisition: "starter", rarity: "common", description: "Skate Shoes from the studio wardrobe." },
  { id: "shoe_clog", name: "Garden Clogs", slot: "shoes", acquisition: "starter", rarity: "common", description: "Garden Clogs from the studio wardrobe." },
  { id: "head_beret", name: "Gallery Beret", slot: "headwear", acquisition: "starter", rarity: "common", description: "Gallery Beret from the studio wardrobe." },
  { id: "head_bucket", name: "Canvas Bucket", slot: "headwear", acquisition: "starter", rarity: "common", description: "Canvas Bucket from the studio wardrobe." },
  { id: "head_straw", name: "Garden Straw", slot: "headwear", acquisition: "starter", rarity: "common", description: "Garden Straw from the studio wardrobe." },
  { id: "head_pilot", name: "Aviator Helmet", slot: "headwear", acquisition: "starter", rarity: "common", description: "Aviator Helmet from the studio wardrobe." },
  { id: "head_bow", name: "Ribbon Bow", slot: "headwear", acquisition: "starter", rarity: "common", description: "Ribbon Bow from the studio wardrobe." },
  { id: "eye_shades", name: "Sunset Shades", slot: "eyewear", acquisition: "starter", rarity: "common", description: "Sunset Shades from the studio wardrobe." },
  { id: "eye_goggles", name: "Workshop Goggles", slot: "eyewear", acquisition: "starter", rarity: "common", description: "Workshop Goggles from the studio wardrobe." },
  { id: "eye_star", name: "Star Lenses", slot: "eyewear", acquisition: "starter", rarity: "common", description: "Star Lenses from the studio wardrobe." },
  { id: "eye_half", name: "Reading Glasses", slot: "eyewear", acquisition: "starter", rarity: "common", description: "Reading Glasses from the studio wardrobe." },
  { id: "eye_cat", name: "Cat Eyes", slot: "eyewear", acquisition: "starter", rarity: "common", description: "Cat Eyes from the studio wardrobe." },
  { id: "eye_patch", name: "Pilot Patch", slot: "eyewear", acquisition: "starter", rarity: "common", description: "Pilot Patch from the studio wardrobe." },
  { id: "back_guitar", name: "Travel Guitar", slot: "backAccessory", acquisition: "starter", rarity: "common", description: "Travel Guitar from the studio wardrobe." },
  { id: "back_wings", name: "Paper Wings", slot: "backAccessory", acquisition: "starter", rarity: "common", description: "Paper Wings from the studio wardrobe." },
  { id: "back_board", name: "Skate Deck", slot: "backAccessory", acquisition: "starter", rarity: "common", description: "Skate Deck from the studio wardrobe." },
  { id: "back_scroll", name: "Blueprint Roll", slot: "backAccessory", acquisition: "starter", rarity: "common", description: "Blueprint Roll from the studio wardrobe." },
  { id: "back_quiver", name: "Ranger Quiver", slot: "backAccessory", acquisition: "starter", rarity: "common", description: "Ranger Quiver from the studio wardrobe." },
  { id: "back_satchel", name: "Courier Bag", slot: "backAccessory", acquisition: "starter", rarity: "common", description: "Courier Bag from the studio wardrobe." },
  { id: "back_flag", name: "Studio Pennant", slot: "backAccessory", acquisition: "starter", rarity: "common", description: "Studio Pennant from the studio wardrobe." },
  { id: "held_book", name: "Focus Journal", slot: "heldItem", acquisition: "starter", rarity: "common", description: "Focus Journal from the studio wardrobe." },
  { id: "held_pencil", name: "Drafting Pencil", slot: "heldItem", acquisition: "starter", rarity: "common", description: "Drafting Pencil from the studio wardrobe." },
  { id: "held_plant", name: "Tiny Fern", slot: "heldItem", acquisition: "starter", rarity: "common", description: "Tiny Fern from the studio wardrobe." },
  { id: "held_camera", name: "Film Camera", slot: "heldItem", acquisition: "starter", rarity: "common", description: "Film Camera from the studio wardrobe." },
  { id: "held_brush", name: "Paint Brush", slot: "heldItem", acquisition: "starter", rarity: "common", description: "Paint Brush from the studio wardrobe." },
  { id: "held_mic", name: "Studio Mic", slot: "heldItem", acquisition: "starter", rarity: "common", description: "Handheld studio microphone." },
  { id: "comp_dog", name: "Corgi", slot: "companion", acquisition: "starter", rarity: "common", description: "Corgi from the studio wardrobe." },
  { id: "comp_frog", name: "Moss Frog", slot: "companion", acquisition: "starter", rarity: "common", description: "Moss Frog from the studio wardrobe." },
  { id: "comp_bot", name: "Desk Bot", slot: "companion", acquisition: "starter", rarity: "common", description: "Desk Bot from the studio wardrobe." },
  { id: "comp_bee", name: "Clockwork Bee", slot: "companion", acquisition: "starter", rarity: "common", description: "Clockwork Bee from the studio wardrobe." },
  { id: "comp_owl", name: "Barn Owl", slot: "companion", acquisition: "starter", rarity: "common", description: "Barn Owl from the studio wardrobe." },
  { id: "comp_bunny", name: "Snow Rabbit", slot: "companion", acquisition: "starter", rarity: "common", description: "Snow Rabbit from the studio wardrobe." },
  { id: "comp_fox", name: "Ember Fox", slot: "companion", acquisition: "starter", rarity: "common", description: "Ember Fox from the studio wardrobe." },
] as const;

export type ServerItemSlot =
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

export type ServerEquipSlot =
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

export interface ServerCatalogEntry {
  id: string;
  name: string;
  slot: ServerItemSlot;
  acquisition: "starter" | "shop" | "drop" | "milestone";
  priceGold?: number;
  minLevel?: number;
  /** Momentum added while this item is equipped. Keep in sync with the client catalog. */
  momentumBonus?: number;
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
  { id: "bg_observatory", name: "Night Observatory", slot: "background", acquisition: "shop", priceGold: 110, minLevel: 2, momentumBonus: 1 },
  { id: "bg_loft", name: "Botanical Loft", slot: "background", acquisition: "shop", priceGold: 130, minLevel: 2 },

  // Tops / Outfits
  { id: "top_hoodie", name: "Focus Hoodie", slot: "topOutfit", acquisition: "starter" },
  { id: "top_sweater", name: "Ribbed Crewneck", slot: "topOutfit", acquisition: "starter" },
  { id: "top_apron", name: "Artisan Apron", slot: "topOutfit", acquisition: "shop", priceGold: 45 },
  { id: "top_jacket", name: "Studio Jacket", slot: "topOutfit", acquisition: "shop", priceGold: 65 },
  { id: "top_coat", name: "Alchemist Coat", slot: "topOutfit", acquisition: "shop", priceGold: 120, minLevel: 2, momentumBonus: 2 },
  { id: "top_tunic", name: "Ranger Tunic", slot: "topOutfit", acquisition: "shop", priceGold: 105 },

  // Bottoms
  { id: "bot_trousers", name: "Slate Trousers", slot: "bottoms", acquisition: "starter" },
  { id: "bot_shorts", name: "Studio Shorts", slot: "bottoms", acquisition: "starter" },
  { id: "bot_overalls", name: "Workshop Overalls", slot: "bottoms", acquisition: "shop", priceGold: 50 },
  { id: "bot_pleated", name: "Tailored Skirt", slot: "bottoms", acquisition: "shop", priceGold: 45, momentumBonus: 1 },

  // Headwear
  { id: "head_none", name: "No Headwear", slot: "headwear", acquisition: "starter" },
  { id: "head_beanie", name: "Knit Beanie", slot: "headwear", acquisition: "starter" },
  { id: "head_cap", name: "Minimal Cap", slot: "headwear", acquisition: "shop", priceGold: 35, momentumBonus: 1 },
  { id: "head_headphones", name: "Studio Headphones", slot: "headwear", acquisition: "shop", priceGold: 85 },
  { id: "head_wizard", name: "Pointed Scholar Hat", slot: "headwear", acquisition: "shop", priceGold: 115, minLevel: 2, momentumBonus: 2 },
  { id: "head_crown", name: "Brass Crown", slot: "headwear", acquisition: "shop", priceGold: 220, minLevel: 3 },

  // Eyewear
  { id: "eye_none", name: "No Eyewear", slot: "eyewear", acquisition: "starter" },
  { id: "eye_round", name: "Round Specs", slot: "eyewear", acquisition: "starter" },
  { id: "eye_frames", name: "Studio Frames", slot: "eyewear", acquisition: "shop", priceGold: 40 },
  { id: "eye_visor", name: "Focus Visor", slot: "eyewear", acquisition: "shop", priceGold: 95, momentumBonus: 1 },
  { id: "eye_monocle", name: "Brass Monocle", slot: "eyewear", acquisition: "shop", priceGold: 90 },

  // Back Accessories
  { id: "back_none", name: "No Back Gear", slot: "backAccessory", acquisition: "starter" },
  { id: "back_pack", name: "Canvas Backpack", slot: "backAccessory", acquisition: "shop", priceGold: 55 },
  { id: "back_cape", name: "Explorer Cape", slot: "backAccessory", acquisition: "shop", priceGold: 110, minLevel: 2, momentumBonus: 3 },
  { id: "back_steam", name: "Kettle Steam Pack", slot: "backAccessory", acquisition: "shop", priceGold: 175, minLevel: 3, momentumBonus: 2 },

  // Held Items
  { id: "held_none", name: "Empty Hands", slot: "heldItem", acquisition: "starter" },
  { id: "held_mug", name: "Studio Mug", slot: "heldItem", acquisition: "starter" },
  { id: "held_laptop", name: "Field Laptop", slot: "heldItem", acquisition: "shop", priceGold: 60 },
  { id: "held_kettle", name: "Brass Kettle", slot: "heldItem", acquisition: "shop", priceGold: 95 },
  { id: "held_lantern", name: "Night Lantern", slot: "heldItem", acquisition: "shop", priceGold: 85, momentumBonus: 2 },

  // Companions
  { id: "comp_kettle", name: "Classic Kettle", slot: "companion", acquisition: "starter" },
  { id: "comp_cat", name: "Tuxedo Pixel Cat", slot: "companion", acquisition: "shop", priceGold: 75 },
  { id: "comp_wisp", name: "Steam Spirit", slot: "companion", acquisition: "shop", priceGold: 120, momentumBonus: 1 },

  // Desktop Pet Skins
  ...studioWardrobe,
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
  "shoes",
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
  shoes: "shoe_court",
  topOutfit: "top_studio",
  eyewear: "eye_round",
  headwear: "head_none",
  heldItem: "held_book",
  companion: "comp_kettle",
  petSkin: "skin_kettle_v2",
};

export const VALID_ARCHETYPES = new Set(["artisan", "architect", "alchemist", "ranger"]);
export const VALID_SKIN_TONES = new Set<string>(appearanceOptions.skinTone);
export const VALID_HAIR_STYLES = new Set<string>(appearanceOptions.hairStyle);
export const VALID_HAIR_COLORS = new Set<string>(appearanceOptions.hairColor);
export const VALID_EXPRESSIONS = new Set<string>(appearanceOptions.expression);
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
