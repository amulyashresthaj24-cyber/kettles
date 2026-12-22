import { Application, Container, MeshSimple, Sprite, Texture } from "pixi.js";
import { blend, drape, rotate, sample, smooth, trackLeg, type Expression, type Point, type Sample, type Study } from "@/lib/rpg/pleats";
import { dyePigment, dyes, type Capsule, type Slot } from "@/lib/rpg/capsule";
import { paintHand, paintJournal, portrait, type Hand } from "./portrait";
import { cuffs, grips, hats, legLengths, necklines } from "@/lib/rpg/rig";
import type { Look } from "@/lib/rpg/wardrobe";
import type { WardrobePose } from "@/lib/rpg/playback";
import layers from "../layers/paths.json";
import { createShore, width, height } from "./shore";

type Paint = CanvasRenderingContext2D;
type Part = Record<string, string>;
type Pose = Sample & Partial<WardrobePose>;
type Warp = (v: Point, pose: Pose) => Point;
const body = layers.base_clean;
const pieces: Record<string, Record<string, Part>> = layers;

function texture(w: number, h: number, paint: (ctx: Paint) => void) {
  const source = document.createElement("canvas");
  source.width = w;
  source.height = h;
  paint(source.getContext("2d")!);
  const tex = Texture.from(source);
  tex.source.scaleMode = "nearest";
  return tex;
}

// UVs always point into the unposed art. Only positions change each tick.
function fabric(parent: Container, tex: Texture, rect: number[], warp: Warp) {
  const [x, y, w, h] = rect;
  const cols = Math.ceil(w / 4), rows = Math.ceil(h / 4);
  const points: Point[] = [], uv = [], indices = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const k = points.length, next = k + cols + 1;
      const p = { x: x + i * w / cols, y: y + j * h / rows };
      points.push(p);
      uv.push(p.x / tex.width, p.y / tex.height);
      if (i < cols && j < rows) indices.push(k, k + 1, next, next, k + 1, next + 1);
    }
  }
  const vertices = new Float32Array(uv.length);
  const mesh = new MeshSimple({ texture: tex, vertices, uvs: new Float32Array(uv),
    indices: new Uint32Array(indices), topology: "triangle-list" });
  parent.addChild(mesh);
  return (pose: Pose) => {
    points.forEach((v, i) => {
      const p = warp(v, pose);
      vertices[i * 2] = p.x;
      vertices[i * 2 + 1] = p.y;
    });
  };
}

function character(parent: Container, style: CSSStyleDeclaration, outfit: Capsule, look?: Look) {
  const kit = look?.equipped;
  const tee = outfit.top === "top_none", baseShorts = outfit.bottom === "bot_none";
  const shirt = pieces[outfit.top] ?? body, shoes = pieces[outfit.shoes] ?? body, pants = pieces[outfit.bottom] ?? body;
  const skirt = outfit.bottom === "bot_pleated", sailor = outfit.top === "top_sailor";
  const token = (key: string) => style.getPropertyValue("--" + key).trim();
  const hair = look?.appearance.hairStyle ?? "swept";
  const fringe = hair === "swept" || hair === "bob";
  const hairArt = pieces["hair_" + hair];
  const bareHead = !fringe && !hairArt;
  const fit = outfit.wearHat && hats[outfit.hat];
  const portraitArt = portrait(token, outfit.longHair, look?.appearance.expression === "wink", bareHead);
  const ink = token("line"), skin = token("skin"), paper = token("paper");
  function pigment(color: string, slot?: Slot) {
    const dye = slot && outfit.colors[slot];
    if (color.startsWith("var(")) return token(color.slice(6, -1));
    return dye && dye !== "Original" ? dyePigment(color, token(dyes[dye])) : color;
  }
  function lining(part: Part, slot: Slot) {
    const shade = Object.keys(part).find(key => key.startsWith("rgb("));
    return shade ? pigment(shade, slot) : ink;
  }
  const liningTop = sailor || tee ? paper : lining(shirt.main, "top");
  const liningBottom = lining(pants.main, "bottom");
  const art = (paint: (ctx: Paint) => void) => texture(192, 208, paint);
  function layer(ctx: Paint, slot: Slot | undefined, ...parts: Part[]) {
    for (const part of parts) for (const [color, d] of Object.entries(part)) {
      ctx.fillStyle = pigment(color, slot);
      ctx.fill(new Path2D(d));
    }
  }
  function patch(ctx: Paint, d: string, fill: string, edge = true) {
    const path = new Path2D(d);
    ctx.fillStyle = fill;
    ctx.fill(path);
    if (edge) {
      ctx.lineWidth = 1.7;
      ctx.strokeStyle = ink;
      ctx.lineJoin = "round";
      ctx.stroke(path);
    }
  }

  const shadow = parent.addChild(new Sprite(texture(92, 12, c => {
    c.fillStyle = ink;
    c.fill(new Path2D("M0 5H6V3H14V2H23V1H68V2H78V3H86V5H92V8H83V10H69V11H23V10H10V8H0Z"));
  })));
  shadow.anchor.set(.5);
  shadow.position.set(94, 199);
  const hips = parent.addChild(new Container());
  const torso = new Container();
  torso.pivot.set(95, 121);
  const updates: ((pose: Pose) => void)[] = [];
  if (kit && !outfit.bag && pieces[kit.backAccessory]) {
    const pack = hips.addChild(new Sprite(art(c => layer(c, undefined, pieces[kit.backAccessory].main))));
    pack.pivot.set(95, 121);
    updates.push(pose => {
      pack.position.copyFrom(torso.position);
      pack.rotation = pose.lean + pose.hair * .015;
    });
  }

  if (outfit.longHair) {
    const locks = torso.addChild(new Container());
    locks.pivot.set(94, 62);
    updates.push(fabric(locks, art(portraitArt.lengths), [54, 26, 86, 66], (v, pose) => {
      const free = smooth((v.y - 40) / 47);
      return { x: v.x + free * (pose.hem * .65 + pose.hair), y: v.y - free * pose.hair * .6 };
    }));
    updates.push(pose => {
      locks.position.copyFrom(head.position);
      locks.rotation = head.rotation;
    });
  }
  if (!skirt) {
    hips.addChild(new Sprite(art(c => {
      // The last pixels on the base waistband belonged to the resting hand.
      // Keep the seat inside the leg roots even on a deep knee bend.
      if (baseShorts) {
        c.beginPath();
        c.rect(74, 114, 38, 18);
        c.clip();
      }
      patch(c, "M75 124H114V130L105 136H83L75 130Z", liningBottom);
      layer(c, baseShorts ? undefined : "bottom", pants.main);
    })));
  }
  for (const near of [false, true]) {
    const x = near ? 106 : 83;
    const limb = art(c => {
      if (!baseShorts && pants.shinR) {
        // Extend the inside seam under the ankle so lifted shoes overlap the cuff.
        patch(c, `M${x - 7} 168h14v15h-14Z`, liningBottom);
        layer(c, "bottom", near ? pants.thighR : pants.thighL, near ? pants.shinR : pants.shinL);
        return;
      }
      layer(c, undefined, near ? body.thighR : body.thighL, near ? body.shinR : body.shinL);
      if (!baseShorts && pants.thighR) layer(c, "bottom", near ? pants.thighR : pants.thighL);
      if (outfit.shoes === "shoe_none") return;
      // Socks extend into the shoe opening and move with the calf.
      c.translate(x + (near ? 2 : 0), 0);
      patch(c, "M-6 171H6V178L5 187H-5L-6 178Z", paper);
      patch(c, "M-5 173H6V175H-5Z", token("navy"), false);
    });
    // Legs taper behind the pleats. Trousers and shorts stay anchored at the belt.
    const area = skirt ? [x - 14, 144, 28, 46] : [x - 16, 128, 32, 61];
    updates.push(fabric(hips, limb, area, (v, pose) => {
      if (!skirt) return trackLeg(v, pose, near);
      const p = { x: x + (v.x - x) * (.35 + .65 * smooth((v.y - 144) / 14)), y: v.y };
      const l = near ? pose.right : pose.left;
      const joint = legLengths.hip + legLengths.thigh;
      const upper = rotate(p, x, legLengths.hip, l.upper);
      const lower = rotate(p, x, joint, l.lower);
      return blend({ x: upper.x + l.center - x, y: upper.y },
        { x: l.knee.x + lower.x - x, y: l.knee.y + lower.y - joint }, smooth((p.y - joint + 6) / 12));
    }));
    const foot = hips.addChild(new Sprite(art(c => layer(c, shoes === body ? undefined : "shoes", near ? shoes.footR : shoes.footL))));
    foot.pivot.set(shoes === body ? x : x + (near ? 2 : 3), 184);
    foot.scale.set(.87, .94);
    updates.push(pose => {
      const l = near ? pose.right : pose.left;
      foot.position.set(l.foot.x, l.foot.y + 1);
      foot.rotation = l.pitch;
    });
  }

  function sleeve(near: boolean) {
    const sx = near ? 116 : 77, ex = near ? (tee ? 117 : 122) : (tee ? 74 : 71);
    const cloth = art(c => {
      if (tee) {
        // These inventory cutouts end at the torso. Draw a complete arm in
        // bind space so rotating it exposes an outlined elbow on either side.
        // Leave the wrist end open so the hand can overlap without a dark band.
        patch(c, near ? "M114 121L115 101L113 84L122 83L123 98L124 103L121 121"
          : "M69 117L70 104L73 84L81 85L79 99L78 105L75 117", skin);
        patch(c, near ? "M114 87H122V92H117L117 100L116 109L115 118V101Z"
          : "M73 86H80L79 92H75L73 99L71 107L72 99Z", token("skin-mid"), false);
        const cap = near ? "M110 74Q116 69 120 76L123 87L111 89Z"
          : "M83 73Q76 69 72 75L70 86L82 89Z";
        patch(c, cap, paper);
        c.clip(new Path2D(cap));
        if (near) layer(c, undefined, shirt.armR);
        else {
          c.globalAlpha = .19;
          patch(c, "M70 83L77 84L79 77L83 75V91H69Z", ink, false);
          patch(c, "M70 84L82 87V88L70 85Z", ink, false);
        }
        return;
      }
      // Finish the seam that was hidden under the torso in the source image.
      patch(c, near ? "M113 77L119 78L124 86L121 99L116 112L114 122L110 119L113 98Z"
        : "M79 76L73 76L69 83L66 92L63 102L62 113L74 119L78 99L81 81Z", liningTop);
      layer(c, "top", near ? shirt.armR : shirt.armL, near ? shirt.wristR : shirt.wristL);
      if (!near) {
        c.strokeStyle = ink;
        c.lineWidth = 1.65;
        c.stroke(new Path2D("M73 76L69 83L66 92L63 102L62 113"));
      }
    });
    const held = near && kit && pieces[kit.heldItem] ? kit.heldItem : undefined;
    const prop = held ? torso.addChild(new Sprite(art(c => layer(c, undefined, pieces[held].main)))) : null;
    if (prop && held) prop.pivot.set(...grips[held]);
    const journal = near && kit && (held === "held_book" || (!held && !tee))
      ? torso.addChild(new Sprite(texture(42, 32, c => paintJournal(c, token)))) : null;
    journal?.pivot.set(36, 20);
    const palm = torso.addChild(new Container());
    const shapes: Hand[] = near ? ["rest", "fist"] : ["rest", "unfurl", "open", "fist"];
    const hands = shapes.map(shape => {
      const sprite = palm.addChild(new Sprite(texture(24, 24, c => paintHand(c, token, shape))));
      sprite.pivot.set(12, 22);
      sprite.rotation = Math.PI;
      sprite.scale.x = near ? -1 : 1;
      return { shape, sprite };
    });
    const [lx, ly, rx, ry] = cuffs[outfit.top];
    const wrist = near ? { x: rx, y: ry - 1 } : { x: tee ? 72 : lx, y: ly - 2 };
    const bend = (v: Point, pose: Sample) => {
      const upper = near ? pose.nearArm * (held ? .56 : 1) : pose.farArm;
      const angle = near ? pose.nearBend : pose.farBend;
      // Dual-joint weighting through the elbow with an anchored shoulder cap.
      const local = rotate(v, ex, 102, angle * smooth((v.y - 94) / 16));
      return rotate(local, sx, 80, upper * (tee ? smooth((v.y - 71) / 9) : smooth((v.y - 68) / 11)));
    };
    updates.push(fabric(torso, cloth, near ? [107, 70, 32, 61] : [56, 70, 30, 60], bend));
    updates.push(pose => {
      const open = !!(pose.journal && journal);
      const gesture: Hand = open || held || pose.sprint > .34 ? "fist" : near || pose.wave < .33 ? "rest"
        : pose.wave < .77 ? "unfurl" : "open";
      for (const { sprite, shape } of hands) sprite.visible = shape === gesture;
      const hand = bend(wrist, pose);
      palm.position.set(hand.x, hand.y);
      palm.rotation = near ? pose.nearArm + pose.nearBend + .1 : pose.farArm + pose.farBend + pose.wrist;
      if (prop) {
        prop.visible = !open;
        palm.rotation = pose.nearArm * .56 + pose.nearBend;
        prop.position.set(hand.x - 5 * Math.sin(palm.rotation), hand.y + 5 * Math.cos(palm.rotation));
        prop.rotation = -pose.lean + palm.rotation * .1;
      }
      if (journal) {
        journal.visible = open;
        journal.position.set(hand.x - 6, hand.y + 2);
        journal.rotation = -pose.lean + (palm.rotation - 1.5) * .22;
      }
    });
  }

  // Back sleeve can pass behind the blouse. The other passes over the pleats.
  sleeve(false);
  if (skirt) updates.push(fabric(hips, art(c => layer(c, "bottom", pants.main)), [64, 111, 62, 51], (v, pose) => {
    const p = drape(v, pose);
    const fold = smooth((v.y - 121) / 33) * (pose.sitting ? 1 : smooth((pose.lift - 11) / 10));
    return { x: p.x - 17 * fold, y: p.y - 4 * fold };
  }));
  hips.addChild(torso);
  updates.push(fabric(torso, art(c => {
    // The source hem corners extend under the resting hands. Complete those
    // sides with a tapered lining so loose pixels don't follow a raised cuff.
    if (tee) {
      // Keep the original knit and collar, excluding the arm pixels that
      // used to be painted down the sides of the stationary sprite.
      const seam = "M76 74L85 67L96 66L108 69L115 74L109 88L106 97L110 113H78L81 93V87Z";
      patch(c, seam, paper);
      c.save();
      c.clip(new Path2D(seam));
      layer(c, undefined, body.tee);
      c.restore();
    }
    else {
      patch(c, "M77 77L92 69L113 75L116 88L113 105L114 123L110 127L105 128H79L73 124L75 105Z", liningTop);
      layer(c, "top", shirt.main);
    }
    patch(c, (necklines[outfit.top] ?? "M88 67Q92 71 98 69L102 65") + "V55H90V63Z", skin);
    patch(c, "M91 58H101V65H99V67H95V66H91Z", token("skin-mid"), false);
    patch(c, "M91 58H101V61H99V63H96V64H91Z", token("skin-low"), false);
  }), [65, 52, 64, 83], (v, pose) => {
    if (!sailor) {
      const edge = smooth((v.y - 110) / 19);
      return { x: v.x + edge * pose.hem * .14, y: v.y - edge * pose.hair * .42 };
    }
    // Free ends of the neckerchief follow through. The knot and collar stay put.
    const weight = smooth((v.y - 89) / 16) * smooth((115 - v.y) / 10) *
      smooth((19 - Math.abs(v.x - 92)) / 9);
    return { x: v.x + pose.hem * weight * .26, y: v.y - pose.hair * weight * .44 };
  }));
  if (outfit.bag) {
    // The inventory bag hangs from a short loop. Register the pouch separately
    // and join it to the shoulder with a strap that follows its sway.
    updates.push(fabric(torso, art(c => {
      patch(c, "M110 71L115 75L86 119L78 115Z", token("webbing"));
      patch(c, "M99 88L104 92L101 97L96 93Z", token("gold"));
      c.translate(78, 110);
      c.scale(.68, .68);
      c.translate(-64, -104);
      c.beginPath();
      c.rect(39, 104, 50, 41);
      c.clip();
      layer(c, undefined, layers.back_satchel.main);
    }), [58, 68, 60, 74], (v, pose) => {
      const free = smooth((v.y - 76) / 47);
      return { x: v.x + free * (pose.hem * .23 - pose.hair), y: v.y - free * pose.lift * .36 };
    }));
  }
  sleeve(true);

  const head = torso.addChild(new Container());
  head.pivot.set(94, 62);
  head.addChild(new Sprite(art(c => {
    if (bareHead && fit) {
      // A narrow pointed crown leaves the top corners of a bare skull exposed.
      c.beginPath();
      c.rect(0, 23, 192, 185);
      c.clip();
    }
    portraitArt.head(c);
  })));
  const face = head.addChild(new Container());
  // Only upload the small expression layer when a lid or expression changes.
  // The iris pair moves independently at the same cadence as the head.
  const expression = document.createElement("canvas");
  expression.width = 56;
  expression.height = 36;
  const paint = expression.getContext("2d")!;
  paint.translate(-66, -24);
  const detail = face.addChild(new Sprite(Texture.from(expression)));
  detail.texture.source.scaleMode = "nearest";
  detail.position.set(66, 24);
  let lastMood: Sample["mood"] | undefined, lastLid = -1;
  const eyes = face.addChild(new Sprite(art(portraitArt.irises)));
  eyes.pivot.y = 44;
  eyes.y = 44;
  if (outfit.glasses) face.addChild(new Sprite(art(portraitArt.glasses)));
  else if (kit && pieces[kit.eyewear]) {
    const frames = face.addChild(new Sprite(art(c => layer(c, undefined, pieces[kit.eyewear].main))));
    frames.position.set(-1, -4);
  }
  if (fringe || hairArt) updates.push(fabric(head, art(c => {
    if (fringe) portraitArt.fringe(c);
    else layer(c, undefined, hairArt.main);
  }), [54, 0, 84, 84], (v, pose) => {
    const loose = smooth((Math.abs(v.x - 95) - 13) / 20) + .25 * smooth((24 - v.y) / 24);
    const tuck = fit ? smooth((35 - v.y) / 17) : 0;
    const weight = loose * (1 - tuck);
    // Older cuts were drawn over a lower eye line. Lift just the bangs,
    // leaving the temples, bun and ends of braids in place.
    const bangs = fringe ? 0 : smooth((v.y - 18) / 16) * smooth((56 - v.y) / 12)
      * smooth((24 - Math.abs(v.x - 89)) / 8);
    const rise = hair === "shag" || hair === "curly" ? 9 : 5;
    return { x: v.x + pose.hair * weight + (95 - v.x) * tuck * .15,
      y: v.y - .56 * pose.hair * weight + tuck * 7 - bangs * rise };
  }));
  if (outfit.wearHat) {
    const hat = head.addChild(new Sprite(art(c => layer(c, "hat", pieces[outfit.hat].main))));
    const [sx, sy, shift] = fit || [1, 1, 0];
    hat.pivot.x = 96;
    hat.x = 96 + shift;
    // Close the space normally filled by hair, particularly at the earpads.
    const headset = bareHead && outfit.hat === "head_headphones";
    hat.scale.set(sx * (headset ? .86 : bareHead && fit ? .9 : 1), sy);
    if (headset) hat.y = 2;
  }
  if (kit && pieces[kit.companion]) {
    const buddy = parent.addChild(new Sprite(art(c => layer(c, undefined, pieces[kit.companion].main))));
    buddy.pivot.set(154, 199);
    updates.push(pose => {
      buddy.scale.set(1 - pose.stride * .2);
      buddy.position.set(155 + pose.stride * 10, 199 - pose.stride * Math.abs(pose.lift) * .46);
    });
  }
  return (pose: Pose, transparent = false) => {
    shadow.visible = !transparent;
    shadow.alpha = pose.sitting ? .21 : .21 + pose.lift * .009;
    shadow.scale.x = .92 + pose.lift * .018;
    hips.y = pose.lift;
    torso.rotation = pose.lean;
    torso.position.set(95, 121 + pose.shoulder);
    head.position.set(94 + pose.nod * 1.6, 63 - pose.stride * .5 + (pose.gazeY ?? 0) * 1.5);
    head.rotation = pose.tilt;
    face.x = pose.nod * (pose.looking ? 2.8 : .94);
    face.y = pose.looking ? (pose.gazeY ?? 0) * 1.75 : 0;
    if (pose.mood !== lastMood || pose.lid !== lastLid) {
      paint.clearRect(66, 24, 56, 36);
      portraitArt.features(paint, pose.mood, pose.lid);
      detail.texture.source.update();
      lastMood = pose.mood;
      lastLid = pose.lid;
    }
    eyes.visible = pose.mood !== "Joy" && pose.lid !== 2;
    eyes.x = pose.gaze * 1.28;
    eyes.y = 44 + (pose.gazeY ?? 0) * .9;
    eyes.scale.y = pose.lid === 1 ? .45 : pose.mood === "Focused" ? .68 : 1;
    for (const update of updates) update(pose);
  };
}

export async function mountStudy(canvas: HTMLCanvasElement) {
  const app = new Application();
  // A single string lets Pixi try other backends. These meshes need WebGL,
  // so let the wardrobe's SVG preview take over if initialization fails.
  await app.init({ canvas, width, height, resolution: 2, autoStart: false, backgroundAlpha: 0,
    antialias: false, preference: ["webgl"], preserveDrawingBuffer: true });
  const style = getComputedStyle(canvas);
  const scenery = app.stage.addChild(new Container());
  const shore = createShore(scenery, style, texture);
  // Only the active costume owns textures. Animation, direction, expression
  // and background swaps never allocate another WebGL context.
  let current: Capsule | undefined;
  let actor: Container | undefined;
  let update: ReturnType<typeof character>;
  function present(pose: Pose, outfit: Capsule, look?: Look, transparent = false) {
    if (!actor || current !== outfit) {
      actor?.destroy({ children: true, texture: true, textureSource: true });
      actor = app.stage.addChild(new Container());
      actor.pivot.x = 95;
      actor.position.set(width / 2, 16);
      update = character(actor, style, outfit, look);
      current = outfit;
    }
    scenery.visible = !transparent && (!look || look.equipped.background === "bg_harbor");
    actor.scale.x = pose.mirror ? -1 : 1;
    update(pose, transparent);
    app.render();
  }
  return {
    draw(state: Study, plain: boolean, expression: Expression, outfit: Capsule) {
      shore(state.time, state.distance, plain);
      present(sample(state, expression), outfit);
    },
    render(pose: WardrobePose, outfit: Capsule, look: Look, transparent = false) {
      if (!transparent && look.equipped.background === "bg_harbor") shore(pose.time, pose.distance, false);
      present(pose, outfit, look, transparent);
    },
    destroy() {
      app.destroy({ removeView: false }, { children: true, texture: true, textureSource: true });
    },
  };
}
