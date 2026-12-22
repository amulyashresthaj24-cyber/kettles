import { describe, expect, it } from "vitest";
import { advance, drape, sample, sequence, startStudy, step, trackLeg, type Mode } from "./pleats";
import { legLengths } from "./rig";

function play(mode: Mode, seconds: number) {
  const s = startStudy();
  for (let i = 0; i < Math.round(seconds / step); i++) advance(s, mode);
  return s;
}

describe("harbor motion study", () => {
  it("lets the wrist lead two sweeps while the upper arm holds still", () => {
    const s = play("Wave", .57);
    const raised = sample(s);
    const wrists: number[] = [];
    for (let i = 0; i < 125; i++) {
      advance(s, "Wave");
      const p = sample(s);
      expect(Math.abs(p.farArm - raised.farArm)).toBeLessThan(.04);
      wrists.push(p.wrist);
    }
    expect(Math.max(...wrists) - Math.min(...wrists)).toBeGreaterThan(.46);
    for (let i = 0; i < 106; i++) advance(s, "Wave");
    expect(sample(s).wave).toBeLessThan(.04);
  });

  it("animates expressions independently of the body and eyelids", () => {
    const s = play("Sequence", 1);
    const joy = sample(s);
    expect(joy.mood).toBe("Joy");
    expect(sample(s, "Calm")).toEqual({ ...joy, mood: "Calm" });
    expect(sample(play("Sequence", 1.61)).lid).toBe(2);
    expect(sample(play("Sequence", 3)).mood).toBe("Smile");
    expect(sample(play("Sequence", 6)).mood).toBe("Focused");
    expect(sample(play("Idle", 1.5)).mood).toBe("Curious");
  });

  it("starts the greeting from the current arm position on a manual switch", () => {
    const s = play("Run", 1.35);
    const previous = sample(s);
    advance(s, "Wave");
    const first = sample(s);
    expect(first.wave).toBe(0);
    expect(Math.abs(previous.farArm - first.farArm)).toBeLessThan(.16);
  });

  it("loops the sequence with a recovery before the next wave", () => {
    expect([0, 3, 5, 9, 11, 12].map(sequence)).toEqual(["Wave", "Walk", "Run", "Walk", "Idle", "Wave"]);
    const s = play("Sequence", 11.8);
    expect(s.stride).toBeLessThan(.001);
    expect(Math.abs(s.hem)).toBeLessThan(2.5);
  });

  it.each(["Walk", "Run"] as const)("locks planted shoes to the pier and keeps bone lengths through %s", mode => {
    const s = play(mode, 2);
    const { hip, thigh, shin } = legLengths;
    const previous = { left: NaN, right: NaN };
    const travel = { left: 0, right: 0 };
    let maxSlide = 0, maxHeightError = 0;
    for (let i = 0; i < 150; i++) {
      advance(s, mode);
      const p = sample(s);
      for (const side of ["left", "right"] as const) {
        const { foot, knee, center, inAir } = p[side];
        expect(Math.hypot(knee.x - center, knee.y - hip)).toBeCloseTo(thigh);
        expect(Math.hypot(foot.x - knee.x, foot.y - knee.y)).toBeCloseTo(shin);
        const x = inAir ? NaN : foot.x - s.distance;
        if (Number.isFinite(x - previous[side])) {
          maxSlide = Math.max(maxSlide, Math.abs(x - previous[side]));
          travel[side]++;
        }
        if (!inAir) maxHeightError = Math.max(maxHeightError, Math.abs(foot.y + p.lift - 184));
        previous[side] = x;
      }
    }
    expect(Math.min(travel.left, travel.right)).toBeGreaterThan(25);
    expect(maxSlide).toBeLessThan(.2);
    expect(maxHeightError).toBeLessThan(.65);
  });

  it("anchors the waistband and keeps pleats ordered during transitions", () => {
    const s = startStudy();
    let minSpacing = Infinity, maxLag = 0;
    for (let i = 0; i < 12 / step; i++) {
      advance(s, "Sequence");
      const p = sample(s);
      const waist = { x: 97, y: 118 };
      expect(drape(waist, p)).toEqual(waist);
      maxLag = Math.max(maxLag, s.hem);
      for (let x = 68; x < 120; x += 4) {
        const a = drape({ x, y: 156 }, p);
        const b = drape({ x: x + 4, y: 156 }, p);
        minSpacing = Math.min(minSpacing, b.x - a.x);
      }
    }
    expect(minSpacing).toBeGreaterThan(2);
    expect(maxLag).toBeGreaterThan(6);
  });

  it("keeps both trouser cuffs on the ankles and the outer stripe clear of the knee", () => {
    const s = play("Run", 2);
    for (let i = 0; i < 96; i++) {
      advance(s, "Run");
      const pose = sample(s);
      for (const near of [true, false]) {
        const leg = near ? pose.right : pose.left;
        const x = near ? 106 : 83;
        const ankle = trackLeg({ x, y: 184 }, pose, near);
        expect(ankle.x).toBeCloseTo(leg.foot.x);
        expect(ankle.y).toBeCloseTo(leg.foot.y);
        const stripe = trackLeg({ x: x + 8, y: 159 }, pose, near);
        expect(Math.hypot(stripe.x - leg.knee.x, stripe.y - leg.knee.y)).toBeCloseTo(8);
      }
    }
  });

  it("follows the eyes with the head and lets the fabric settle after stopping", () => {
    const s = play("Run", 2);
    const lag = s.hem;
    advance(s, "Idle", 1);
    expect(s.hem).toBeGreaterThan(lag * .9);
    expect(s.gaze).toBeGreaterThan(s.nod);
    for (let i = 0; i < 240; i++) advance(s, "Idle");
    expect(Math.abs(s.hem)).toBeLessThan(2.5);
  });
});
