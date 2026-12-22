import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import registration from "@/../public/character/layers/registration.json";
import config from "@/../public/pet/pet.config.json";
import paths from "@/components/character/layers/paths.json";
import { atlasRows, cell, clips, frameCell, legLengths, motions, poseFor, runningHips, sheet, type Motion } from "./rig";
import { choices, cleanLook, presets, resolveLook, sections, type Section } from "./wardrobe";
import { CHARACTER_CATALOG, DEFAULT_EQUIPPED, validateEquippedPatch } from "./catalog";
import { validateServerEquippedPatch } from "@/../supabase/functions/_shared/character-catalog";

describe("character wardrobe", () => {
  it("ships registered path art for every item, plus ten or more choices per section", () => {
    expect(registration.size).toEqual([cell.width, cell.height]);
    expect(Object.keys(paths)).toEqual(registration.assets.map(a => a.id));
    expect(new Set(CHARACTER_CATALOG.map(item => item.id)).size).toBe(CHARACTER_CATALOG.length);
    for (const section of Object.keys(sections) as Section[]) {
      const items = choices(section).filter(({ id }) => id !== "none" && !id.endsWith("_none"));
      expect(items.length, section).toBeGreaterThanOrEqual(10);
      for (const item of items) {
        if (section === "background") {
          expect(existsSync("public/character/scenes/" + item.id + ".webp")).toBe(true);
        } else if (!["skinTone", "hairColor", "expression"].includes(section)) {
          const id = section === "hairStyle" ? "hair_" + item.id : item.id;
          expect(registration.assets.find(a => a.id === id)?.slot).toBe(section);
          expect(Object.keys(paths[id as keyof typeof paths]).length).toBeGreaterThan(0);
          expect(existsSync("public/character/layers/" + section + "/" + id + ".png")).toBe(true);
        }
      }
    }
  });

  it("keeps the clean pose empty and validates it on both sides", () => {
    expect(cleanLook.appearance.hairStyle).toBe("none");
    for (const [key, id] of Object.entries(cleanLook.equipped)) {
      if (key !== "background" && key !== "petSkin") expect(id).toMatch(/_none$/);
    }
    expect(validateEquippedPatch(cleanLook.equipped, [])).toBeNull();
    expect(validateServerEquippedPatch({ ...cleanLook.equipped }, [])).toBeNull();
  });

  it("restores missing shoes for old profiles and rejects stale or wrong-slot IDs", () => {
    const { equipped } = resolveLook(undefined, { topOutfit: "top_hoodie", bottoms: "eye_round", headwear: "unknown" });
    expect(equipped).toEqual({ ...DEFAULT_EQUIPPED, topOutfit: "top_hoodie" });
    for (const look of Object.values(presets)) {
      expect(resolveLook(look.appearance, look.equipped)).toEqual(look);
    }
  });

  it("keeps footwear independent of knees and the skirt on the waist", () => {
    for (const { id } of registration.assets.filter(a => a.slot === "shoes")) {
      const parts = paths[id as keyof typeof paths];
      expect(Object.keys(parts).sort(), id).toEqual(["footL", "footR"]);
    }
    expect(Object.keys(paths.bot_pleated)).toEqual(["main"]);
    expect(paths.base_clean.footL).toBeDefined();
    expect(paths.base_clean.footR).toBeDefined();
  });

  it("plants each foot level in turn and bends the recovering knee", () => {
    const radians = Math.PI / 180;
    const { hip, thigh, shin } = legLengths;
    for (const frame of [1, 5]) {
      const p = poseFor("running_left", frame);
      const [x, upper, bend, ankle, recovery] = frame === 1 ?
        [runningHips.L, p.leftLeg, p.leftKnee, p.leftFoot, p.rightKnee] :
        [runningHips.R, p.rightLeg, p.rightKnee, p.rightFoot, p.leftKnee];
      const lower = upper + bend;
      expect(x - thigh * Math.sin(upper * radians) - shin * Math.sin(lower * radians)).toBeCloseTo(86);
      expect(p.lift + hip + thigh * Math.cos(upper * radians) + shin * Math.cos(lower * radians)).toBeCloseTo(184);
      expect(lower + ankle).toBeCloseTo(0);
      expect(recovery).toBeLessThan(-85);
      expect(p.airborne).toBe(false);
    }
    for (let frame = 0; frame < 8; frame++) {
      const p = poseFor("running_left", frame);
      expect(poseFor("running_right", frame)).toEqual({ ...p, mirror: true });
      expect(p.airborne).toBe(frame === 3 || frame === 7);
      expect(p.leftKnee).toBeLessThan(0);
      expect(p.rightKnee).toBeLessThan(0);
    }
  });

  it("tracks all look cells without shifting the neck or blinking", () => {
    const angles = Array.from({ length: 16 }, (_, i) => poseFor("look", i));
    expect(new Set(angles.map(p => [p.gazeX, p.gazeY, p.tilt, p.dx, p.dy].join(","))).size).toBe(16);
    for (const p of angles) {
      expect(p.blink).toBe(false);
      expect(p.shoulders).toBe(0);
      expect(Math.abs(p.dx)).toBeLessThanOrEqual(2);
      expect(Math.abs(p.dy)).toBeLessThanOrEqual(2);
    }
  });

  it("matches the pet sheet, including directional aliases and looks", () => {
    expect(atlasRows).toHaveLength(sheet.rows);
    for (const motion of Object.keys(motions) as Motion[]) {
      for (let index = 0; index < clips[motion].frames; index++) {
        const { row, col } = frameCell(motion, index);
        expect(row).toBeLessThan(sheet.rows);
        expect(col).toBeLessThan(sheet.cols);
        if (motion !== "look") expect(row).toBe(config.states[motion].row);
        if (motion !== "sitting") expect(frameCell(atlasRows[row], index)).toEqual({ row, col });
      }
    }
    expect(poseFor("look", 0).dy).toBeLessThan(0);
    expect(poseFor("look", 4).dx).toBeGreaterThan(0);
    expect(poseFor("look", 8).dy).toBeGreaterThan(0);
    expect(poseFor("look", 12).dx).toBeLessThan(0);
    expect(poseFor("waving", 1).leftElbow).toBeGreaterThan(30);
    expect(poseFor("jumping", 2).lift).toBeLessThan(0);
    expect(poseFor("running_left", 2).leftLeg).not.toBe(poseFor("running_left", 2).rightLeg);
  });
});
