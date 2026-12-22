"use client";

import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { collectionOf, fitLook } from "@/lib/rpg/capsule";
import { playbackClips, wardrobePose, type Animation } from "@/lib/rpg/playback";
import type { Motion } from "@/lib/rpg/rig";
import type { Look } from "@/lib/rpg/wardrobe";
import art from "../CharacterAvatar.module.css";
import styles from "./MotionStudy.module.css";

export type Capture = (ctx: CanvasRenderingContext2D, x: number, y: number, motion?: Motion, frame?: number) => void;

type Props = {
  look: Look;
  animation: Animation;
  frame?: number;
  slow: boolean;
  className: string;
  capture: MutableRefObject<Capture | null>;
  onError: () => void;
};

export function MotionAvatar({ look, animation, frame, slow, className, capture, onError }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const outfit = useMemo(() => fitLook(look, collectionOf(look)), [look]);
  const live = useRef({ look, outfit, animation, frame, slow, dirty: true, pointer: undefined as number | undefined });
  useEffect(() => {
    Object.assign(live.current, { look, outfit, animation, frame, slow, dirty: true });
  }, [look, outfit, animation, frame, slow]);

  useEffect(() => {
    const surface = canvas.current!;
    const controls = live.current;
    let disposed = false, request = 0, last = 0, position = 0, gaze = 0;
    let active = controls.animation;
    let view: Awaited<ReturnType<typeof import("./render").mountStudy>> | undefined;

    function pose() {
      return wardrobePose(active, position, controls.look.appearance.expression,
        controls.pointer !== undefined ? gaze : undefined);
    }
    function tick(now: number) {
      if (!view || disposed || document.hidden) return;
      const elapsed = last ? Math.min((now - last) / 1000, .1) : 0;
      last = now;
      const paused = controls.frame !== undefined;
      if (active !== controls.animation) {
        active = controls.animation;
        position = 0;
      }
      const clip = playbackClips[active];
      // Preserve sub-frame timing on pause. Only explicit scrubbing should
      // snap a smoothly animated wrist or knee to an atlas frame.
      if (controls.frame !== undefined) {
        if (Math.floor(position) % clip.frames !== controls.frame) position = controls.frame;
      }
      else position += elapsed * clip.fps * (controls.slow ? .5 : 1);
      if (!paused || controls.dirty) {
        if (!paused) gaze += ((controls.pointer ?? 0) - gaze) * (1 - Math.exp(-elapsed * 9));
        view.render(pose(), controls.outfit, controls.look);
        surface.dataset.frame = String(Math.floor(position) % clip.frames);
        controls.dirty = false;
      }
      request = requestAnimationFrame(tick);
    }
    function resume() {
      cancelAnimationFrame(request);
      last = 0;
      if (!document.hidden) request = requestAnimationFrame(tick);
    }
    import("./render").then(async ({ mountStudy }) => {
      if (disposed) return;
      view = await mountStudy(surface);
      if (disposed) return view.destroy();
      capture.current = (ctx, x, y, motion, index) => {
        if (!view) return;
        const snapshot = motion ? wardrobePose(motion, index ?? 0, controls.look.appearance.expression) : pose();
        view.render(snapshot, controls.outfit, controls.look, true);
        // Center the 192 × 208 registration in a slightly larger crop for jumps.
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(surface, 222, 8, 420, 455, x, y, 192, 208);
        controls.dirty = true;
      };
      document.addEventListener("visibilitychange", resume);
      resume();
    }).catch(() => { if (!disposed) onError(); });

    return () => {
      disposed = true;
      capture.current = null;
      document.removeEventListener("visibilitychange", resume);
      cancelAnimationFrame(request);
      view?.destroy();
    };
  }, [capture, onError]);

  const scene = look.equipped.background;
  return <div className={`${styles.screen} ${className}`}
    style={scene === "bg_harbor" ? undefined : { backgroundImage: `url(/character/scenes/${scene}.webp)` }}>
    <canvas ref={canvas} className={art.sprite} data-avatar="" role="img" aria-label="Your character"
      data-tone={outfit.skin} data-hair={outfit.hair}
      onPointerMove={event => {
        const bounds = event.currentTarget.getBoundingClientRect();
        live.current.pointer = Math.max(-1, Math.min(1, ((event.clientX - bounds.left) / bounds.width - .5) * 5));
      }}
      onPointerLeave={() => { live.current.pointer = undefined; }}/>
  </div>;
}
