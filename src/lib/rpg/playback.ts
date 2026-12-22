import { advance, mix, sample, smooth, startStudy, step, type Expression, type Mode, type Sample, type Study } from "./pleats";
import { clips, legLengths, motions, poseFor, type Motion } from "./rig";
import type { Expression as Face } from "./types";

export const animations = { ...motions, walk: "Walk", sequence: "Sequence" };
export type Animation = keyof typeof animations;
export const playbackClips = {
  ...clips, walk: { frames: 12, fps: 10.8 }, sequence: { frames: 144, fps: 12 },
  // Keep the atlas cell count but allow time for a two-beat wave and recovery.
  waving: { ...clips.waving, fps: clips.waving.frames / 3 },
};
export const moods = {
  auto: "Auto", calm: "Calm", cheerful: "Smile", grin: "Joy", curious: "Curious", focused: "Focused",
  determined: "Focused", wink: "Smile", amazed: "Curious", sleepy: "Calm", proud: "Smile",
} satisfies Record<Face, Expression>;

const radians = Math.PI / 180;
const tau = Math.PI * 2;

// A reproducible timeline for scrubbing, paused edits and the atlas exporter.
// Cache the spring simulation once per movement, independent of the costume.
const tracks = new Map<Mode, Study[]>();
function track(mode: Mode, time: number) {
  let frames = tracks.get(mode);
  if (!frames) {
    frames = [startStudy()];
    tracks.set(mode, frames);
  }
  const index = Math.round(time / step);
  while (frames.length <= index) {
    const state = { ...frames[frames.length - 1] };
    advance(state, mode);
    frames.push(state);
  }
  return { ...frames[index] };
}

function leg(near: boolean, upper: number, bend: number, pitch: number) {
  const { hip, thigh, shin } = legLengths;
  const center = near ? 106 : 83;
  const lower = upper + bend;
  const knee = { x: center - thigh * Math.sin(upper), y: hip + thigh * Math.cos(upper) };
  const foot = { x: knee.x - shin * Math.sin(lower), y: knee.y + shin * Math.cos(lower) };
  return { center, knee, foot, upper, lower, pitch, inAir: false };
}

function keyframes(p: Sample, motion: Motion, frame: number) {
  const start = Math.floor(frame);
  const from = poseFor(motion, start);
  const to = poseFor(motion, start + 1);
  const interpolate = (key: keyof typeof from) =>
    mix(Number(from[key]), Number(to[key]), smooth(frame - start));
  const angle = (key: keyof typeof from) => radians * interpolate(key);
  p.shoulder += interpolate("shoulders") * .55;
  p.tilt += angle("tilt");
  p.farArm += angle("leftArm");
  p.nearArm += angle("rightArm");
  p.farBend += angle("leftElbow");
  p.nearBend += angle("rightElbow");
  if (motion === "failed" && from.blink) p.lid = 2;
  if (motion === "jumping" || motion === "sitting") {
    p.left = leg(false, angle("leftLeg"), angle("leftKnee"), angle("leftLeg") + angle("leftKnee") + angle("leftFoot"));
    p.right = leg(true, angle("rightLeg"), angle("rightKnee"), angle("rightLeg") + angle("rightKnee") + angle("rightFoot"));
    // Contact poses keep the lower sole grounded. Leave room above a hat at the apex.
    const contact = 184 - Math.max(p.left.foot.y, p.right.foot.y);
    p.lift = motion === "sitting" ? contact : Math.min(contact, interpolate("lift"));
    p.hair -= p.lift * .12;
    p.hem += p.lift * .23;
    if (motion === "sitting") p.lean = -.06;
  }
  return interpolate("gazeY");
}

export function wardrobePose(animation: Animation, index: number, expression: Face, pointer?: number) {
  const { frames, fps } = playbackClips[animation];
  const frame = Math.max(0, index) % frames;
  const cycle = frame / frames;
  const time = Math.max(0, index) / fps;
  const run = animation.startsWith("running_") || animation.startsWith("drag_");
  const mirror = animation.endsWith("_right");
  const moving = run || animation === "walk";
  const speed = run ? 1.42 : .9;
  const s = moving ? track(run ? "Run" : "Walk", (3 + cycle) / speed)
    : animation === "sequence" ? track("Sequence", cycle * 12)
    : animation === "waving" ? track("Wave", cycle * 3)
    : track("Idle", time % 12);
  if (moving) {
    s.phase = cycle;
    s.distance = index / frames * (run ? 36 / .36 : 28 / .54);
    // Drag uses the same cells as run at a different rate. Keep both the
    // secondary swing and breathing phase tied to the cell, too.
    s.time = index / frames / speed;
  }
  if (pointer !== undefined && animation !== "look") {
    s.gaze = s.nod = mirror ? -pointer : pointer;
  }
  const p = sample(s, moods[expression]);
  const reading = animation === "reading" || animation === "review";
  const journal = reading || animation === "working" || animation === "running";
  let gazeY = 0;
  if (animation === "look") {
    p.gaze = Math.sin(cycle * tau);
    gazeY = -Math.cos(cycle * tau);
    p.nod = p.gaze;
    p.tilt = -gazeY * .15;
    p.lid = 0;
    p.shoulder = 0;
  } else if (!moving && animation !== "sequence" && animation !== "idle" && animation !== "waving") {
    gazeY = keyframes(p, animation, frame);
    if (journal) {
      const beat = Math.sin(cycle * tau);
      p.gaze = .8 * beat;
      p.nod = p.gaze * .55;
      p.nearArm = reading ? .05 : -.08;
      p.nearBend = (reading ? 1.44 : 1.60) + .085 * beat;
      p.farArm = .4;
      p.farBend = -.71;
      p.tilt = (reading ? -.14 : -.06) + beat * .025;
      if (expression === "auto") p.mood = "Focused";
    }
    if (animation === "failed") {
      const rest = smooth((frame - 3) / 3) * (1 - smooth(frame - 7));
      p.left = leg(false, 1.16 * rest, -1.73 * rest, 0);
      p.right = leg(true, 1.08 * rest, -1.67 * rest, 0);
      p.lift = 184 - Math.max(p.left.foot.y, p.right.foot.y);
      p.lean = -.25 * rest;
      p.nearBend = 1.03 * rest;
      p.gaze = 0;
      gazeY = rest;
    }
    if (animation === "jumping" && expression === "auto") p.mood = "Smile";
  }
  if (expression === "sleepy") p.lid = Math.max(1, p.lid);
  return { ...p, mirror, gazeY, journal, looking: animation === "look",
    distance: s.distance * (mirror ? -1 : 1), sitting: animation === "sitting" };
}
export type WardrobePose = ReturnType<typeof wardrobePose>;
