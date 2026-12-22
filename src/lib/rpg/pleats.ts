// Motion study. Coordinates are in the original 192 x 208 wardrobe registration.
import { legLengths } from "./rig";

export const modes = ["Sequence", "Idle", "Wave", "Walk", "Run"] as const;
export type Mode = typeof modes[number];
export const expressions = ["Auto", "Calm", "Smile", "Joy", "Curious", "Focused"] as const;
export type Expression = typeof expressions[number];
export type Mood = Exclude<Expression, "Auto">;
export type Point = { x: number; y: number };
const tau = 2 * Math.PI;
const sin = (turn: number) => Math.sin(turn * tau);
const cos = (turn: number) => Math.cos(turn * tau);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function smooth(t: number) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}

export function rotate({ x, y }: Point, cx: number, cy: number, angle: number) {
  const s = Math.sin(angle), c = Math.cos(angle);
  return { x: cx + (x - cx) * c - (y - cy) * s, y: cy + (x - cx) * s + (y - cy) * c };
}

export function blend(a: Point, b: Point, t: number) {
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) };
}

export function startStudy() {
  return {
    time: 0, phase: 0, distance: 0, stride: 0, sprint: 0, greeting: 0, waveTime: 0,
    gaze: 0, nod: 0, hem: 0, velocity: 0, hair: 0, hairVelocity: 0,
  };
}
export type Study = ReturnType<typeof startStudy>;

export function sequence(t: number) {
  const beat = t % 12;
  if (beat < 2.2) return "Wave";
  if (beat < 4.7) return "Walk";
  if (beat < 8.3) return "Run";
  if (beat < 10) return "Walk";
  return "Idle";
}

// One planted interval and a return arc. X advances at the same speed as
// the boardwalk during support. On release, the heel leads the recovery.
function leg(s: Study, near: boolean, lift: number, support: number, reach: number) {
  const phase = (s.phase + (near ? .5 : 0)) % 1;
  const inAir = phase > support;
  const t = inAir ? (phase - support) / (1 - support) : phase / support;
  const arc = inAir ? sin(t / 2) : 0;
  const dx = inAir ? reach * cos(t / 2) + (near ? 1 : .9) * 5 * sin(t)
    : reach * (2 * t - 1);
  const dy = arc * (8 + s.sprint * 17) * (1 + .36 * cos(t / 2));
  const pitch = inAir ? arc * (-.42 - .64 * s.sprint - .57 * cos(t / 2)) : 0;
  const { hip, thigh, shin } = legLengths;
  const x = dx * s.stride;
  const y = thigh + shin - lift - dy * s.stride;
  const length = Math.min(thigh + shin, Math.hypot(x, y));
  const upper = Math.atan2(-x, y) + Math.acos(Math.min(1,
    (thigh * thigh + length * length - shin * shin) / (2 * thigh * length)));
  const lower = Math.atan2(-x, y) - Math.acos(Math.min(1,
    (shin * shin + length * length - thigh * thigh) / (2 * shin * length)));
  const origin = near ? 106 : 83;
  const center = mix(origin, near ? 100 : 90, s.stride);
  const knee = { x: center - Math.sin(upper) * thigh, y: hip + Math.cos(upper) * thigh };
  const foot = { x: knee.x - Math.sin(lower) * shin, y: knee.y + Math.cos(lower) * shin };
  return { center, upper, lower, knee, foot, pitch: pitch * s.stride, inAir };
}

function gait(s: Study) {
  const support = mix(.54, .36, s.sprint);
  const reach = mix(14, 18, s.sprint);
  const impact = cos((s.phase - support / 2) * 2);
  // At contact the hip must be low enough to reach the planted ankle
  // without stretching the leg or sliding the shoe toward the body.
  const length = legLengths.thigh + legLengths.shin;
  const contact = length - Math.sqrt(length * length - reach * reach);
  const amplitude = mix(1.1, 4.2, s.sprint);
  const lift = s.stride * (contact + .18 + amplitude * (impact - cos(support)));
  return { support, reach, lift, impact };
}

// Fixed simulation step keeps the two spring tracks independent of refresh rate.
export const step = 1 / 120;
export function advance(s: Study, mode: Mode, pointer?: number) {
  const action = mode === "Sequence" ? sequence(s.time) : mode;
  s.time += step;
  const approach = (a: number, b: number, rate: number) => mix(a, b, 1 - Math.exp(-step * rate));
  const moving = action === "Walk" || action === "Run";
  s.stride = approach(s.stride, moving ? 1 : 0, 9);
  s.sprint = approach(s.sprint, action === "Run" ? 1 : 0, 7);
  // Enter each greeting from rest, even when selected midway through a run.
  const waving = action === "Wave";
  s.waveTime = waving ? (s.waveTime + step) % 3 : 0;
  const raise = smooth((s.waveTime - .06) / .36);
  const lower = smooth((s.waveTime - 1.81) / .37);
  s.greeting = approach(s.greeting, raise - lower, 16);
  const { support, reach, impact } = gait(s);
  const speed = mix(.90, 1.42, s.sprint);
  s.phase = (s.phase + speed * step) % 1;
  s.distance += s.stride * speed * 2 * reach / support * step;

  const focus = pointer ?? (moving ? -.81 : waving ? .55 : sin(s.time * .17));
  s.gaze = approach(s.gaze, focus, 24);
  s.nod = approach(s.nod, s.gaze, 6);
  const wind = 1.3 * sin(s.time * .61) + .5 * sin(s.time * 1.24);
  const drag = s.stride * (3 + 7 * s.sprint + 3.1 * sin(s.phase - .2) + 1.8 * impact);
  s.velocity += step * (155 * (wind + drag - s.hem) - 14 * s.velocity);
  s.hem += s.velocity * step;
  s.hairVelocity += step * (260 * (.42 * wind + s.stride * (1.2 + impact) - s.hair) - 20 * s.hairVelocity);
  s.hair += s.hairVelocity * step;
}

function moodFor(s: Study): Mood {
  if (s.waveTime > .08 && s.waveTime < 2.35) {
    return s.waveTime > .78 && s.waveTime < 1.34 ? "Joy" : "Smile";
  }
  if (s.sprint > .46) return "Focused";
  if (s.stride > .33) return "Smile";
  return Math.abs(s.gaze) > .82 ? "Curious" : "Calm";
}

export function sample(s: Study, expression: Expression = "Auto") {
  const { support, reach, impact, lift } = gait(s);
  const left = leg(s, false, lift, support, reach);
  const right = leg(s, true, lift, support, reach);
  const breath = sin(s.time * .43);
  const pump = cos(s.phase) * s.stride;
  const wave = s.greeting;
  const sway = sin(s.time * .29) * (1 - s.stride);
  // A pair of wrist-led arcs, followed by a hold before the elbow drops.
  const beat = (s.waveTime - .46) * 1.46;
  const swing = smooth((s.waveTime - .27) / .28) * (1 - smooth((s.waveTime - 1.54) / .28));
  const blinkAt = s.time % 5.7;
  const blinkDistance = Math.min(Math.abs(blinkAt - 1.61), Math.abs(blinkAt - 4.81));
  return {
    left, right, lift, stride: s.stride, sprint: s.sprint, wave, hem: s.hem, hair: s.hair, time: s.time,
    mood: expression === "Auto" ? moodFor(s) : expression,
    lid: blinkDistance < .047 ? 2 : blinkDistance < .084 ? 1 : 0,
    gaze: s.gaze, nod: s.nod,
    lean: s.stride * (-.038 - .082 * s.sprint) - wave * .026 + sway * .014,
    shoulder: -.68 * breath - .55 * wave - s.stride * .64 * impact,
    tilt: .044 * s.nod + .042 * wave + .058 * s.stride + .012 * breath,
    nearArm: .035 * sway + pump * (.36 + .32 * s.sprint) - s.stride * (.09 + .16 * s.sprint),
    nearBend: .035 * breath + s.stride * (.18 + 1.05 * s.sprint) + .09 * wave,
    farArm: mix(-pump * (.35 + .34 * s.sprint) - .20 * s.stride, 1.16, wave),
    farBend: mix(s.stride * (.27 + 1.04 * s.sprint), 1.60 + .105 * swing * sin(beat), wave),
    wrist: wave * (.31 + .25 * swing * sin(beat - .11)),
  };
}
export type Sample = ReturnType<typeof sample>;

// Rotating the cloth through the knee keeps the stripe on the outside of
// the bend. Interpolating its end positions would cut through the joint.
export function trackLeg(p: Point, pose: Sample, near: boolean) {
  const l = near ? pose.right : pose.left;
  const x = near ? 106 : 83;
  const joint = legLengths.hip + legLengths.thigh;
  const kneeTurn = (l.lower - l.upper) * smooth((p.y - joint + 11) / 22);
  const bent = rotate(p, x, joint, kneeTurn);
  const thigh = rotate(bent, x, legLengths.hip, l.upper);
  return blend(p, { x: thigh.x + l.center - x, y: thigh.y }, smooth((p.y - 128) / 13));
}

// The top rows stay on the waistband. Below the hips the near and far
// thighs share influence, with extra room at each edge for a long stride.
export function drape(p: Point, pose: Sample): Point {
  const t = smooth((p.y - 120) / 40);
  const side = (p.x - 95) / 27;
  const front = Math.min(0, pose.left.knee.x - 83, pose.right.knee.x - 106);
  const back = Math.max(0, pose.left.knee.x - 83, pose.right.knee.x - 106);
  const ripple = sin(pose.time * 1.45 + side * .65) * (.38 + pose.stride * .46);
  const pull = mix(front, back, smooth((side + 1) / 2));
  const trail = pose.hem * (.61 + .26 * side);
  // A high running knee pushes the front panel out above the loose hem.
  const rise = smooth((155 - Math.min(pose.left.knee.y, pose.right.knee.y)) / 20);
  const flare = pose.sprint * rise * smooth((p.y - 121) / 18) * smooth((99 - p.x) / 28);
  return {
    x: p.x + t * (.57 * pull + trail + side * (1 + pose.stride) + ripple) - 17 * flare,
    y: p.y + t * (ripple - Math.abs(pull) * .15 - Math.abs(trail) * .39 + .75 * side * pose.stride) - 5 * flare,
  };
}
