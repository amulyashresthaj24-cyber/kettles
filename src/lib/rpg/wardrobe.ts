import { appearanceOptions, CHARACTER_CATALOG, DEFAULT_APPEARANCE, DEFAULT_EQUIPPED, getCatalogItem } from "./catalog";
import type { CharacterAppearance, EquippedLoadout } from "./types";
import { validWardrobeStyle } from "@/../supabase/functions/_shared/character-catalog";

export type Look = { appearance: CharacterAppearance; equipped: EquippedLoadout };
export type Section = keyof typeof appearanceOptions | Exclude<keyof EquippedLoadout, "petSkin">;
export const sections: Record<Section, string> = {
  topOutfit: "Tops", bottoms: "Bottoms", shoes: "Shoes", headwear: "Hats",
  hairStyle: "Hair", hairColor: "Hair color", skinTone: "Skin", expression: "Expression",
  eyewear: "Eyewear", backAccessory: "Back gear", heldItem: "Handhelds",
  companion: "Companions", background: "Scenes",
};
export const groups = {
  Clothing: ["topOutfit", "bottoms", "shoes", "headwear"],
  Appearance: ["hairStyle", "hairColor", "skinTone", "expression"],
  Accessories: ["eyewear", "backAccessory", "heldItem"],
  Companions: ["companion"], Scenes: ["background"],
} satisfies Record<string, Section[]>;

export function resolveLook(appearance?: Partial<CharacterAppearance>, equipped?: Partial<EquippedLoadout>): Look {
  const look = { ...DEFAULT_APPEARANCE };
  for (const key of Object.keys(appearanceOptions) as (keyof typeof appearanceOptions)[]) {
    const value = appearance?.[key];
    if (value && (appearanceOptions[key] as readonly string[]).includes(value)) Object.assign(look, { [key]: value });
  }
  if (validWardrobeStyle(appearance?.style)) look.style = appearance.style;
  const kit = { ...DEFAULT_EQUIPPED };
  for (const key of Object.keys(kit) as (keyof EquippedLoadout)[]) {
    const value = equipped?.[key];
    if (value && getCatalogItem(value)?.slot === key) kit[key] = value;
  }
  return { appearance: look, equipped: kit };
}
export const cleanLook = resolveLook({ hairStyle: "none" }, {
  topOutfit: "top_none", bottoms: "bot_none", shoes: "shoe_none", eyewear: "eye_none",
  heldItem: "held_none", companion: "comp_none",
});
export const presets = {
  Original: resolveLook(),
  Artisan: resolveLook({ hairStyle: "curly", expression: "cheerful" }, {
    topOutfit: "top_apron", headwear: "head_beret", heldItem: "held_brush", shoes: "shoe_oxford",
    bottoms: "bot_linen", companion: "comp_cat", background: "bg_desk",
  }),
  Architect: resolveLook({ hairStyle: "bob", skinTone: "tan", expression: "focused" }, {
    topOutfit: "top_varsity", headwear: "head_headphones", heldItem: "held_laptop", shoes: "shoe_high",
    backAccessory: "back_scroll", eyewear: "eye_frames", companion: "comp_bot", background: "bg_arcade",
  }),
  Alchemist: resolveLook({ hairStyle: "braids", hairColor: "silver", skinTone: "umber" }, {
    topOutfit: "top_coat", headwear: "head_wizard", heldItem: "held_lantern", shoes: "shoe_loafer",
    backAccessory: "back_cape", eyewear: "eye_monocle", companion: "comp_wisp", background: "bg_observatory",
  }),
  Ranger: resolveLook({ hairStyle: "shag", hairColor: "copper", expression: "wink" }, {
    topOutfit: "top_tunic", headwear: "head_bucket", heldItem: "held_camera", shoes: "shoe_hiker",
    bottoms: "bot_cargo", backAccessory: "back_pack", eyewear: "eye_none", companion: "comp_fox", background: "bg_ridge",
  }),
};

export function choices(section: Section) {
  if (section in appearanceOptions) {
    return appearanceOptions[section as keyof typeof appearanceOptions].map(id => ({
      id: String(id), name: id.charAt(0).toUpperCase() + id.slice(1),
    }));
  }
  return CHARACTER_CATALOG.filter(item => item.slot === section);
}

export function changeLook(look: Look, section: Section, id: string): Look {
  if (section === "hairColor" && look.appearance.hairStyle === "none") {
    look = { ...look, appearance: { ...look.appearance, hairStyle: DEFAULT_APPEARANCE.hairStyle } };
  }
  const part = section in appearanceOptions ? "appearance" : "equipped";
  return { ...look, [part]: { ...look[part], [section]: id } };
}

export function shuffleLook(look: Look, allowed: (id: string) => boolean) {
  for (const key of Object.keys(sections) as Section[]) {
    const options = choices(key).filter(({ id }) => key in appearanceOptions || allowed(id));
    if (options.length) look = changeLook(look, key, options[Math.floor(Math.random() * options.length)].id);
  }
  return look;
}
