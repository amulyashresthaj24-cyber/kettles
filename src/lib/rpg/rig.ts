import config from "@/../public/pet/pet.config.json";
import type { PetAnimationState } from "@/lib/pet";

export type Motion = PetAnimationState | "look";
export const motions: Record<Motion, string> = {
  idle: "Idle", waving: "Wave", jumping: "Jump", running_left: "Run left",
  running_right: "Run right", working: "Work", reading: "Read", waiting: "Wait",
  sitting: "Sit", look: "Look around", failed: "Rest", drag_left: "Drag left",
  drag_right: "Drag right", running: "Focus timer", review: "Review",
};
export const clips = { ...config.states, look: { frames: 16, fps: 4, loop: true, row: 9 } };
export const sheet = config.sheet;
export const cell = config.cell;
export const atlasRows: Motion[] = [
  "idle", "running_right", "running_left", "waving", "jumping", "failed",
  "waiting", "working", "reading", "look", "look",
];

export function frameCell(state: Motion, index: number) {
  const col = Math.max(0, Math.floor(index)) % clips[state].frames;
  return { row: clips[state].row + Math.floor(col / sheet.cols), col: col % sheet.cols };
}

// Ankle position and shoe pitch on the source grid. The first three keys
// roll from heel to toe, then the foot leaves the floor and folds back.
const stride = [
  [68, 184, 11], [86, 184, 0], [106, 179, -16], [125, 171, -32],
  [137, 164, -54], [122, 161, -68], [90, 159, -36], [66, 166, -7],
];

export const legLengths = { hip: 128, thigh: 31, shin: 25 };
export const runningHips = { L: 94, R: 96 };

export const grips: Record<string, [number, number]> = {
  held_book: [121, 131], held_laptop: [125, 130], held_camera: [126, 128],
  held_plant: [116, 129], held_kettle: [114, 120], held_lantern: [116, 126],
  held_mug: [115, 123], held_pencil: [113, 124], held_brush: [118, 125], held_mic: [118, 124],
};

// Positions in the 192 × 208 registration frame. Attachments are measured
// from the cuff, not the same point in the middle of every prop.
export const cuffs: Record<string, [number, number, number, number]> = {
  top_none: [71, 118, 117, 122],
  top_apron: [68, 115, 121, 121],
  top_coat: [67, 121, 119, 123],
  top_hoodie: [68, 119, 119, 122],
  top_jacket: [68, 119, 119, 122],
  top_rain: [68, 119, 118, 122],
  top_sailor: [68, 121, 118, 124],
  top_studio: [68, 124, 120, 126],
  top_sweater: [68, 117, 119, 121],
  top_tunic: [67, 120, 119, 122],
  top_varsity: [68, 121, 118, 123],
  top_flannel: [68, 119, 119, 122],
};

// Scale the brim around the head's center, leaving room for brows and
// glasses. Headsets, bows and crowns sit over the uncompressed hair.
export const hats: Record<string, [number, number, number]> = {
  head_cap: [.94, .85, 1], head_beanie: [.96, .89, 2], head_straw: [.88, .80, -1],
  head_wizard: [.94, .84, -1], head_bucket: [.93, .87, 0], head_beret: [.99, .92, 1],
  head_pilot: [.98, .95, 0],
};

// The neck stays with the torso while the chin moves. Fit its lower
// edge to the opening painted on the standalone inventory garment.
export const necklines: Record<string, string> = {
  top_none: "M88 66Q93 72 102 65",
  top_studio: "M87 67Q91 72 98 69L102 65",
  top_sweater: "M88 68Q90 71 97 70L102 66",
  top_apron: "M88 67Q93 71 98 69L102 65",
  top_hoodie: "M87 68Q92 73 99 70L102 66",
  top_rain: "M86 68Q91 73 98 70L102 66",
  top_jacket: "M87 67Q92 72 99 70L102 65",
  top_sailor: "M86 66L93 73L102 66",
};

// Solve the triangle from hip to planted ankle. The knee always folds
// toward the facing direction, even when the heel is behind the hip.
function runLeg(side: keyof typeof runningHips, frame: number, lift: number) {
  const [x, y, pitch] = stride[frame];
  const { hip, thigh, shin } = legLengths;
  const dx = runningHips[side] - x, dy = y - hip - lift;
  const reach = Math.min(Math.hypot(dx, dy), thigh + shin);
  const aim = Math.atan2(dx, dy);
  const upper = aim + Math.acos((thigh ** 2 + reach ** 2 - shin ** 2) / (2 * thigh * reach));
  const lower = aim - Math.acos((shin ** 2 + reach ** 2 - thigh ** 2) / (2 * shin * reach));
  const deg = 180 / Math.PI;
  return [upper * deg, (lower - upper) * deg, pitch - lower * deg];
}

// Angles are local rotations around the bind-pose joints, in degrees.
// Both renderers consume the same motion clock, including static look cells.
export function poseFor(state: Motion, index: number) {
  const frame = Math.max(0, Math.floor(index)) % clips[state].frames;
  const phase = frame * 2 * Math.PI / clips[state].frames;
  const wave = Math.sin(phase);
  const swing = Math.round(wave * 3);
  const p = {
    mirror: state.endsWith("_right"), lift: 0, shoulders: -Math.round((1 - Math.cos(phase)) * .8),
    tilt: 0, lean: 0, dx: 0, dy: 0, blink: frame === 4,
    gazeX: 0, gazeY: 0, running: false, airborne: false,
    leftFoot: 0, rightFoot: 0,
    leftArm: 0, rightArm: 0, leftElbow: 0, rightElbow: 0,
    leftLeg: 0, rightLeg: 0, leftKnee: 0, rightKnee: 0,
  };
  switch (state) {
    case "running_left": case "running_right": case "drag_left": case "drag_right": {
      const step = frame % 4;
      p.running = true;
      p.airborne = step === 3;
      p.lift = [8, 10, 4, -2][step];
      p.shoulders = [0, 1, 0, -1][step];
      p.lean = -7;
      p.tilt = 5;
      [p.leftLeg, p.leftKnee, p.leftFoot] = runLeg("L", frame, p.lift);
      [p.rightLeg, p.rightKnee, p.rightFoot] = runLeg("R", (frame + 4) % 8, p.lift);
      const pump = [-30, -23, -6, 15, 26, 21, 6, -16];
      p.leftArm = 9 + pump[frame] * .62;
      p.rightArm = pump[(frame + 4) % 8];
      p.leftElbow = 86 + Math.round(p.leftArm * .6);
      p.rightElbow = 66 + Math.round(p.rightArm * .4);
      p.blink = false;
      break;
    }
    case "waving":
      p.leftArm = [0, 65, 82, 38][frame];
      p.leftElbow = [0, 76, 84, 62][frame];
      p.tilt = [0, -3, -5, -2][frame];
      p.blink = false;
      break;
    case "jumping": {
      p.lift = [6, -6, -11, -4, 5][frame];
      p.airborne = frame > 0 && frame < 4;
      p.leftArm = [-8, 30, 54, 22, -6][frame];
      p.rightArm = -p.leftArm * .7;
      p.leftLeg = [29, 12, 42, 19, 26][frame];
      p.rightLeg = [26, 4, 24, 11, 22][frame];
      p.leftKnee = [-54, -22, -74, -32, -49][frame];
      p.rightKnee = [-52, -28, -79, -44, -49][frame];
      p.leftFoot = -(p.leftLeg + p.leftKnee) * (p.airborne ? .48 : 1);
      p.rightFoot = -(p.rightLeg + p.rightKnee) * (p.airborne ? .48 : 1);
      p.shoulders = p.airborne ? 0 : 2;
      p.blink = false;
      break;
    }
    case "failed":
      p.shoulders = Math.min(6, frame * 2);
      p.tilt = -Math.min(10, frame * 2);
      p.blink = frame > 2;
      break;
    case "waiting":
      p.tilt = swing;
      p.gazeX = Math.sign(swing);
      break;
    case "working": case "running":
      p.tilt = -4;
      p.gazeY = 1;
      p.rightArm = -14;
      p.rightElbow = 78 + swing;
      p.leftArm = -10;
      p.leftElbow = -28 - swing;
      break;
    case "reading": case "review":
      p.tilt = -6 + Math.sign(swing);
      p.gazeX = Math.sign(swing);
      p.gazeY = 1;
      p.rightArm = -8;
      p.rightElbow = 103;
      p.leftElbow = -32;
      break;
    case "sitting":
      p.lift = 21;
      p.leftLeg = 63;
      p.rightLeg = 56;
      p.leftKnee = -63;
      p.rightKnee = -56;
      p.rightElbow = 58;
      break;
    case "look":
      // The v2 pet tracks clockwise from twelve o'clock.
      p.gazeX = Math.round(1.5 * wave);
      p.gazeY = -Math.round(1.5 * Math.cos(phase));
      p.dx = Math.round(2 * wave);
      p.dy = -Math.round(1.5 * Math.cos(phase));
      p.tilt = Math.round(6 * Math.cos(phase));
      p.shoulders = 0;
      p.blink = false;
      break;
  }
  return p;
}
export type Pose = ReturnType<typeof poseFor>;
