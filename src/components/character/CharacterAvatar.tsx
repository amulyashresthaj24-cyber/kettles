"use client";

import { useEffect, useMemo, useState } from "react";
import { useAnalog } from "@/lib/use-analog";
import { cell, clips, frameCell, poseFor, sheet, type Motion } from "@/lib/rpg/rig";
import { resolveLook } from "@/lib/rpg/wardrobe";
import type { CharacterAppearance, EquippedLoadout } from "@/lib/rpg/types";
import { AnalogMascot } from "./layers/AnalogMascot";
import { PixelMascot } from "./layers/PixelMascot";
import { Scene } from "./layers/Scenes";
import styles from "./CharacterAvatar.module.css";

const sizes = { xs: 32, sm: 48, md: 128, lg: 220 };

export type CharacterAvatarProps = {
  appearance?: Partial<CharacterAppearance>;
  equipped?: Partial<EquippedLoadout>;
  size?: keyof typeof sizes;
  label?: string;
  className?: string;
  transparent?: boolean;
  analog?: boolean;
  original?: boolean;
  animation?: Motion;
  paused?: boolean;
  frame?: number;
};

function useFrame(state: Motion, stopped: boolean) {
  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [state]);
  useEffect(() => {
    const { frames, fps, loop } = clips[state];
    if (stopped || frames === 1) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: number;
    function play() {
      clearInterval(timer);
      if (motion.matches || document.hidden) return;
      // Leave a beat after a one-shot in the wardrobe before replaying it.
      const length = loop ? frames : frames + fps;
      timer = window.setInterval(() => setIndex(i => (i + 1) % length), 1000 / fps);
    }
    play();
    motion.addEventListener("change", play);
    document.addEventListener("visibilitychange", play);
    return () => {
      clearInterval(timer);
      motion.removeEventListener("change", play);
      document.removeEventListener("visibilitychange", play);
    };
  }, [state, stopped]);
  return index;
}

export function CharacterAvatar({
  appearance, equipped, size = "md", className, label, animation, paused, frame,
  transparent = false, analog, original = false,
}: CharacterAvatarProps) {
  const look = useMemo(() => resolveLook(appearance, equipped), [appearance, equipped]);
  const displayAnalog = useAnalog();
  const lcd = analog ?? displayAnalog;
  const state = animation ?? "idle";
  const tick = useFrame(state, frame !== undefined || !animation || !!paused);
  const index = frame ?? (tick >= clips[state].frames ? 0 : tick);
  const pose = poseFor(state, index);
  const { row, col } = frameCell(state, index);
  const px = sizes[size];
  const scene = look.equipped.background;
  return (
    <svg data-avatar="" data-frame={index} width={px} height={px} viewBox="0 0 160 160"
      className={`${styles.sprite} ${className ?? ""}`} data-lcd={lcd || undefined}
      data-tone={look.appearance.skinTone} data-hair={look.appearance.hairColor}
      role={label ? "img" : undefined} aria-label={label} aria-hidden={!label}>
      {!transparent && <g data-scene="">{lcd ? <Scene id={scene}/> : <>
        <image width="160" height="160" href={`/character/scenes/${scene}.webp`}/>
        <ellipse cx="79" cy="146" rx={pose.airborne ? 18 : 25} ry="3"
          fill="var(--line)" opacity={pose.airborne ? .13 : .24} stroke="none"/>
      </>}</g>}
      {original ? <svg x="15" y="7" width="130" height="143"
        viewBox={`${col * cell.width} ${row * cell.height} ${cell.width} ${cell.height}`} overflow="hidden">
        <image width={sheet.cols * cell.width} height={sheet.rows * cell.height}
          href="/pet/assets/spritesheet.webp" style={{ imageRendering: "pixelated" }}/>
      </svg> : <g transform={pose.mirror ? "translate(160 0) scale(-1 1)" : undefined}>
        {lcd ? <AnalogMascot {...look} pose={pose}/> :
          <g transform="translate(15.2 10) scale(.675)">
            <PixelMascot {...look} pose={pose}/>
          </g>}
      </g>}
    </svg>
  );
}
