import type { CSSProperties } from "react";

/**
 * Display parts shared by Analog mode and the marketing site. Their styles are
 * in src/app/analog.css.
 */

/** Fixed cells, because the pixel face is proportional. Unlit segments stay faintly visible. */
export function Digits({ value, className = "" }: { value: string; className?: string }) {
  return (
    <span className={`lcd-digits ${className}`}>
      <span className="sr-only">{value}</span>
      {Array.from(value).map((char, i) => {
        const separator = char === ":";
        return (
          <span key={i} aria-hidden data-cell data-sep={separator ? "" : undefined}>
            <i>{separator ? ":" : "8"}</i>
            <b>{char}</b>
          </span>
        );
      })}
    </span>
  );
}

const CAT_STATES = {
  idle: { row: 0, frames: 6 },
  hello: { row: 3, frames: 4 },
  happy: { row: 4, frames: 5 },
  working: { row: 7, frames: 6 },
  drowsy: { row: 6, frames: 6 },
} as const;

/** The Analog desktop companion, from the overlay's own sprite sheet. */
export function Cat({
  state = "idle",
  scale = 0.5,
  beat = 240,
  className = "",
}: {
  state?: keyof typeof CAT_STATES;
  scale?: number;
  /** Milliseconds per frame. */
  beat?: number;
  className?: string;
}) {
  const { row, frames } = CAT_STATES[state];
  return (
    <span
      aria-hidden
      className={`lcd-cat ${className}`}
      style={{ "--s": scale, "--row": row, "--frames": frames, "--beat": `${beat}ms` } as CSSProperties}
    />
  );
}

/** A bar of blocks. `lit` of `total` are on. Decorative: say the number beside it. */
export function Blocks({ lit, total, className = "" }: { lit: number; total: number; className?: string }) {
  return (
    <span aria-hidden className={`lcd-blocks ${className}`}>
      {Array.from({ length: total }, (_, i) => (
        <i key={i} data-on={i < lit ? "" : undefined} />
      ))}
    </span>
  );
}

export type StillName = "tasks" | "sessions" | "projects" | "report" | "reminders" | "invoices" | "missing";

/** A kitchen still life for an empty screen. Baked by scripts/analog/bake.mjs. */
export function Still({ name, className = "" }: { name: StillName; className?: string }) {
  return (
    <span
      aria-hidden
      className={`lcd-still ${className}`}
      style={{ "--still": `url(/images/analog/still-${name}.png)` } as CSSProperties}
    />
  );
}
