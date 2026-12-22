import type { CharacterAppearance, EquippedLoadout } from "./types";
import { cleanLook, type Look } from "./wardrobe";
import type { WardrobeStyle } from "@/../supabase/functions/_shared/character-catalog";

// Each column doubles as the five choices in that slot.
export const collections = {
  Men: [
    { name: "Street", top: "top_jacket", bottom: "bot_track", shoes: "shoe_high", hat: "head_cap" },
    { name: "Campus", top: "top_varsity", bottom: "bot_jeans", shoes: "shoe_court", hat: "head_headphones" },
    { name: "Trail", top: "top_flannel", bottom: "bot_cargo", shoes: "shoe_hiker", hat: "head_bucket" },
    { name: "Skate", top: "top_hoodie", bottom: "bot_shorts", shoes: "shoe_skate", hat: "head_beanie" },
    { name: "Studio", top: "top_studio", bottom: "bot_trousers", shoes: "shoe_oxford", hat: "head_beret" },
  ],
  Women: [
    { name: "Sailor", top: "top_sailor", bottom: "bot_pleated", shoes: "shoe_loafer", hat: "head_straw" },
    { name: "Drizzle", top: "top_rain", bottom: "bot_jeans", shoes: "shoe_rain", hat: "head_bucket" },
    { name: "Garden", top: "top_apron", bottom: "bot_overalls", shoes: "shoe_clog", hat: "head_bow" },
    { name: "Café", top: "top_sweater", bottom: "bot_check", shoes: "shoe_slip", hat: "head_beret" },
    { name: "Ridge", top: "top_tunic", bottom: "bot_linen", shoes: "shoe_runner", hat: "head_beanie" },
  ],
} as const;

export type Collection = keyof typeof collections;
export const slots = { top: "Tops", bottom: "Bottoms", shoes: "Shoes", hat: "Hats" };
export type Slot = keyof typeof slots;
export const dyes = { Cobalt: "blue", Berry: "berry", Pine: "pine", Honey: "gold", Ink: "navy" };
export type Dye = WardrobeStyle["colors"][Slot];
export const hairColors = ["ink", "auburn", "sand", "plum", "silver"] as const;
export const skinTones = ["fair", "warm", "honey", "umber", "deep"] as const;

type SetPiece = typeof collections[Collection][number];
export type Capsule = Record<Slot, string> & {
  colors: WardrobeStyle["colors"];
  wearHat: boolean;
  bag: boolean;
  glasses: boolean;
  longHair: boolean;
  hair: CharacterAppearance["hairColor"];
  skin: CharacterAppearance["skinTone"];
};

export function collectionOf(look: Look): Collection {
  return look.appearance.style?.collection ??
    (collections.Women.some(set => set.top === look.equipped.topOutfit) ? "Women" : "Men");
}

// Remove wearable layers, not the character or the scene. The explicit
// "None" hairstyle remains available for inspecting the bare head.
export function clearOutfit(look: Look): Look {
  const collection = collectionOf(look);
  const { petSkin, background } = look.equipped;
  return {
    appearance: { ...look.appearance, style: { collection, colors: initialLook(collection).colors } },
    equipped: { ...cleanLook.equipped, petSkin, background },
  };
}

export function fitLook({ appearance, equipped }: Look, collection: Collection): Capsule {
  const fallback = initialLook(collection);
  return {
    top: equipped.topOutfit, bottom: equipped.bottoms, shoes: equipped.shoes,
    hat: equipped.headwear === "head_none" ? fallback.hat : equipped.headwear,
    wearHat: equipped.headwear !== "head_none",
    bag: equipped.backAccessory === "back_satchel", glasses: equipped.eyewear === "eye_round",
    longHair: appearance.hairStyle === "bob", skin: appearance.skinTone, hair: appearance.hairColor,
    colors: appearance.style?.colors ?? fallback.colors,
  };
}

export function clothing(outfit: Capsule): Pick<EquippedLoadout, "topOutfit" | "bottoms" | "shoes" | "headwear"> {
  return { topOutfit: outfit.top, bottoms: outfit.bottom, shoes: outfit.shoes,
    headwear: outfit.wearHat ? outfit.hat : "head_none" };
}

// A single garment or color edit must leave independently equipped items
// intact. Selecting a full preset starts with the matching empty-handed pose.
export function applyFit(base: Look, collection: Collection, outfit: Capsule, preset = false): Look {
  const { appearance, equipped } = base;
  const previous = fitLook(base, collection);
  return {
    appearance: {
      ...appearance, style: { collection, colors: outfit.colors },
      hairColor: outfit.hair, skinTone: outfit.skin,
      hairStyle: previous.longHair !== outfit.longHair ||
        (appearance.hairStyle === "none" && previous.hair !== outfit.hair)
        ? outfit.longHair ? "bob" : "swept"
        : appearance.hairStyle,
    },
    equipped: {
      ...equipped, ...clothing(outfit),
      ...preset && { heldItem: "held_none", companion: "comp_none" },
      backAccessory: !preset && previous.bag === outfit.bag ? equipped.backAccessory :
        outfit.bag ? "back_satchel" : "back_none",
      eyewear: !preset && previous.glasses === outfit.glasses ? equipped.eyewear :
        outfit.glasses ? "eye_round" : "eye_none",
    },
  };
}

export function startCollection(base: Look, collection: Collection) {
  const look = applyFit(base, collection, initialLook(collection), true);
  look.appearance.expression = "auto";
  look.equipped.background = "bg_harbor";
  return look;
}

// Old Edge Function releases can accept a request and silently discard
// appearance keys that they do not recognize.
export function matchesSavedStyle(expected: Look, saved: Look) {
  const wanted = expected.appearance.style, actual = saved.appearance.style;
  if (!wanted || !actual) return !wanted && !actual;
  return actual.collection === wanted.collection && (Object.keys(slots) as Slot[])
    .every(slot => actual.colors?.[slot] === wanted.colors[slot]);
}

export function dress(set: SetPiece, previous?: Capsule): Capsule {
  const { name, ...pieces } = set;
  return {
    ...pieces,
    colors: { top: "Original", bottom: "Original", shoes: "Original", hat: "Original" },
    bag: name === "Street" || name === "Café",
    wearHat: name !== "Street" && name !== "Sailor",
    glasses: previous?.glasses ?? true,
    longHair: previous?.longHair ?? false,
    hair: previous?.hair ?? "ink",
    skin: previous?.skin ?? "warm",
  };
}

export function initialLook(collection: Collection): Capsule {
  return { ...dress(collections[collection][0]), longHair: collection === "Women" };
}

export function swapPiece(look: Capsule, slot: Slot, set: SetPiece): Capsule {
  return { ...look, [slot]: set[slot], wearHat: slot === "hat" || look.wearHat };
}

// Transfer the source's light and shade onto the new pigment. Keep outlines,
// white stitching and specular highlights intact. Only runs at outfit changes.
export function dyePigment(color: string, tint: string) {
  if (!tint || !color.startsWith("rgb(")) return color;
  const [r, g, b] = color.match(/\d+/g)!.map(Number);
  const light = .30 * r + .56 * g + .14 * b;
  if (light < 26 || light > 218) return color;
  if (tint.startsWith("var(")) {
    const weight = light < 110 ? .22 + light / 142 : 1 - (light - 110) / 155;
    return `color-mix(in srgb, ${tint} ${weight * 100}%, var(--${light < 110 ? "line" : "paper"}))`;
  }
  const [red, green, blue] = tint.match(/\d+/g)!.map(Number);
  const shade = (channel: number) => {
    const value = light < 110 ? channel * (.22 + light / 142) : channel + (255 - channel) * (light - 110) / 155;
    return Math.round(value);
  };
  return `rgb(${shade(red)} ${shade(green)} ${shade(blue)})`;
}
