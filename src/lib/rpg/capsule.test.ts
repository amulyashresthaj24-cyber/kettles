import { describe, expect, it } from "vitest";
import { getCatalogItem } from "./catalog";
import { applyFit, clearOutfit, collections, dress, dyePigment, fitLook, initialLook, matchesSavedStyle, slots, swapPiece, type Slot } from "./capsule";
import { cuffs } from "./rig";
import { cleanLook, presets, resolveLook } from "./wardrobe";
import { validWardrobeStyle } from "@/../supabase/functions/_shared/character-catalog";
import layers from "@/components/character/layers/paths.json";

describe("motion preview collections", () => {
  it("clears every wearable and dye without changing the character, scene or collection", () => {
    const source = presets.Architect;
    const outfit = fitLook(source, "Women");
    outfit.colors.top = "Berry";
    const clean = clearOutfit(applyFit(source, "Women", outfit));
    expect(clean.appearance).toMatchObject(source.appearance);
    expect(clean.appearance.style).toEqual({ collection: "Women", colors: initialLook("Women").colors });
    expect(clean.equipped).toEqual({ ...cleanLook.equipped, background: source.equipped.background,
      petSkin: source.equipped.petSkin });
    expect(clearOutfit(clean)).toEqual(clean);
  });

  it("keeps an explicit bare scalp until hair is selected or recolored", () => {
    const outfit = fitLook(cleanLook, "Men");
    expect(applyFit(cleanLook, "Men", { ...outfit, glasses: true }).appearance.hairStyle).toBe("none");
    expect(applyFit(cleanLook, "Men", { ...outfit, hair: "silver" }).appearance.hairStyle).toBe("swept");
    expect(applyFit(cleanLook, "Men", { ...outfit, longHair: true }).appearance.hairStyle).toBe("bob");
  });

  it("keeps the chosen cut as clothes change and releases items held in the hands", () => {
    const look = presets.Artisan;
    const next = applyFit(look, "Men", dress(collections.Men[2], fitLook(look, "Men")), true);
    expect(next.appearance.hairStyle).toBe("curly");
    expect(next.equipped.heldItem).toBe("held_none");
  });

  it("validates saved dyes without allowing equipment in appearance metadata", () => {
    const style = { collection: "Women", colors: initialLook("Women").colors };
    expect(validWardrobeStyle(style)).toBe(true);
    for (const invalid of [null, {}, { ...style, equipment: "head_cap" }, { ...style, collection: "bad" },
      { ...style, colors: { ...style.colors, top: "unknown" } }, { ...style, colors: { bottom: "Pine" } }]) {
      expect(validWardrobeStyle(invalid)).toBe(false);
    }
    expect(resolveLook({ style: JSON.parse('{"colors":{}}') }).appearance.style).toBeUndefined();
  });

  it("preserves classic accessories, hair, companion, pet and scene during dye edits", () => {
    const look = presets.Architect;
    const outfit = fitLook(look, "Men");
    const changed = applyFit(look, "Men", { ...outfit, colors: { ...outfit.colors, top: "Pine" } });
    expect(changed.equipped).toEqual(look.equipped);
    expect(changed.appearance).toMatchObject(look.appearance);
    expect(changed.appearance.style?.colors.top).toBe("Pine");
    expect(matchesSavedStyle(changed, look)).toBe(false);
    expect(matchesSavedStyle(changed, resolveLook(changed.appearance, changed.equipped))).toBe(true);
  });

  for (const [name, sets] of Object.entries(collections)) {
    it(`has five registered choices per slot for ${name}`, () => {
      const catalogSlots = { top: "topOutfit", bottom: "bottoms", shoes: "shoes", hat: "headwear" };
      expect(sets).toHaveLength(5);
      for (const slot of Object.keys(slots) as Slot[]) {
        expect(new Set(sets.map(set => set[slot])).size).toBe(5);
        for (const set of sets) {
          expect(getCatalogItem(set[slot])?.slot).toBe(catalogSlots[slot]);
          expect(layers[set[slot]]).toBeDefined();
        }
      }
      for (const set of sets) {
        expect(cuffs[set.top]).toHaveLength(4);
        expect(Object.keys(layers[set.top])).toEqual(expect.arrayContaining(["main", "armR", "armL", "wristL", "wristR"]));
        expect(Object.keys(layers[set.shoes])).toEqual(expect.arrayContaining(["footL", "footR"]));
      }
    });
  }

  it("keeps colors and the rest of the look when swapping a single piece", () => {
    const look = initialLook("Women");
    look.colors.top = "Honey";
    const change = swapPiece(look, "top", collections.Women[2]);
    expect(change).toEqual({ ...look, top: "top_apron" });
    expect(swapPiece(change, "hat", collections.Women[0])).toEqual({ ...change, wearHat: true });
    expect(look.wearHat).toBe(false);
  });

  it("preserves personal appearance and restores clothing colors on preset changes", () => {
    const look = initialLook("Men");
    look.colors.bottom = "Berry";
    look.skin = "deep";
    look.hair = "silver";
    look.glasses = false;
    const next = dress(collections.Men[2], look);
    expect(next).toMatchObject({ skin: "deep", hair: "silver", glasses: false, bag: false, wearHat: true });
    expect(next.colors).toEqual(initialLook("Men").colors);
  });

  it("keeps linework, highlights and differences between fabric shades", () => {
    const tint = "rgb(33 101 88)";
    for (const color of ["var(--line)", "rgb(240 240 240)", "rgb(12 12 12)"]) {
      expect(dyePigment(color, tint)).toBe(color);
    }
    const shadow = dyePigment("rgb(48 24 24)", tint);
    const mid = dyePigment("rgb(144 72 72)", tint);
    expect(shadow).not.toBe(mid);
    expect(mid).not.toBe("rgb(144 72 72)");
  });
});
