import { describe, expect, it } from "vitest";
import { animations, playbackClips, wardrobePose } from "./playback";
import { motions, type Motion } from "./rig";
import { collections, applyFit, dress, initialLook, startCollection, type Collection } from "./capsule";
import { resolveLook } from "./wardrobe";

describe("wardrobe animation playback", () => {
  it("poses every live and exported clip deterministically, including between frames", () => {
    expect(Object.keys(animations)).toEqual(expect.arrayContaining(Object.keys(motions)));
    for (const animation of Object.keys(animations) as (keyof typeof animations)[]) {
      for (let i = 0; i < playbackClips[animation].frames; i += .5) {
        const p = wardrobePose(animation, i, "auto");
        expect(JSON.stringify(p), animation).not.toContain("null");
        expect(p).toEqual(wardrobePose(animation, i, "auto"));
        expect(p.mirror).toBe(animation.endsWith("_right"));
        expect(p.left.foot.y + p.lift).toBeLessThan(185);
        expect(p.right.foot.y + p.lift).toBeLessThan(185);
      }
    }
  });

  it("keeps the alias poses aligned to the shared atlas rows", () => {
    const pairs: [Motion, Motion][] = [
      ["working", "running"], ["reading", "review"], ["running_left", "drag_left"], ["running_right", "drag_right"],
    ];
    for (const [base, alias] of pairs) {
      for (let i = 0; i < playbackClips[base].frames; i++) {
        const a = wardrobePose(base, i, "auto"), b = wardrobePose(alias, i, "auto");
        expect(a.left).toEqual(b.left);
        expect(a.right).toEqual(b.right);
        expect(a.nearArm).toEqual(b.nearArm);
      }
    }
  });

  it("tracks all 16 gaze directions and retains the chosen face during activity", () => {
    const angles = Array.from({ length: 16 }, (_, i) => wardrobePose("look", i, "auto"));
    expect(new Set(angles.map(p => [p.gaze, p.gazeY].join(","))).size).toBe(16);
    expect(angles[0].gazeY).toBe(-1);
    expect(angles[4].gaze).toBe(1);
    expect(angles[8].gazeY).toBe(1);
    expect(angles[12].gaze).toBe(-1);
    for (const motion of Object.keys(motions) as Motion[]) {
      expect(wardrobePose(motion, 1, "cheerful").mood).toBe("Smile");
    }
  });

  it("uses the rig for waving, jumping, seated, working and reading poses", () => {
    expect(wardrobePose("waving", 1, "auto").wave).toBeGreaterThan(.9);
    expect(wardrobePose("jumping", 2, "auto").lift).toBeLessThan(-9);
    expect(wardrobePose("sitting", 0, "auto").left.upper).toBeGreaterThan(1);
    expect(wardrobePose("working", 1, "auto").nearBend).toBeGreaterThan(1);
    expect(wardrobePose("reading", 1, "auto").gazeY).toBeGreaterThan(0);
  });

  it("round-trips all ten fitted outfits through the wardrobe profile", () => {
    for (const key of Object.keys(collections) as Collection[]) {
      const base = startCollection(resolveLook(), key);
      for (const set of collections[key]) {
        const outfit = dress(set, initialLook(key));
        outfit.colors.top = "Pine";
        const saved = applyFit(base, key, outfit, true);
        expect(resolveLook(saved.appearance, saved.equipped)).toEqual(saved);
      }
    }
  });
});
