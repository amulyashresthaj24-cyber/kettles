import type { CSSProperties } from "react";

/** Fixed cells, because the pixel face is proportional. Unlit segments stay faintly visible. */
export function Digits({ value, className = "" }: { value: string; className?: string }) {
  return (
    <span className={`k-digits ${className}`}>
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
      className={`k-cat ${className}`}
      style={{ "--s": scale, "--row": row, "--frames": frames, "--beat": `${beat}ms` } as CSSProperties}
    />
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="37 34 347 48.6" className={className} role="img" aria-label="Kettles" fill="currentColor">
      <rect x="48.83" y="16.27" width="17.77" height="41.08" transform="translate(94.53 -20.91) rotate(90)" />
      <rect x="48.83" y="51.82" width="17.77" height="41.08" transform="translate(130.08 14.64) rotate(90)" />
      <rect x="51.95" y="66.48" width="11.53" height="41.08" transform="translate(144.74 29.3) rotate(90)" />
      <polygon points="37.49 63.48 60.17 45.7 101.25 45.7 101.25 63.48 37.49 63.48" />
      <path d="M151.04,55.64l17.37-20.01h-15.11l-15.77,18.56v-18.56h-12.86v46.38h12.86v-12.05l4.64-5.17h.13l11.26,17.22h15.77l-18.29-26.37Z" />
      <path d="M200.67,68.96v-.63c0-2.69-.22-4.96-.66-6.78-2.54-9.63-8.47-14.45-17.76-14.45-5.21.09-9.59,1.85-13.11,5.31-3.54,3.45-5.3,7.74-5.3,12.83,0,4.4,1.67,8.46,5.04,12.19,3.35,3.71,8.16,5.58,14.43,5.58,6.74,0,12.3-3.86,16.71-11.6v-.13h-11.94c-1.41,1.76-2.89,2.66-4.43,2.66h-.47c-1.16,0-2.41-.35-3.7-1.03-1.39-.69-2.45-1.97-3.19-3.82v-.13h24.39ZM176.16,61.13c.73-2.69,2.89-4.04,6.49-4.04,1.26,0,2.5.31,3.71.92,1.32,1.09,1.98,2.1,1.98,3.02v.09h-12.19Z" />
      <path d="M226.51,57.56v-9.35h-9.91v-12.26h-13.24v12.26h-3.35v9.35h3.35v6.43c0,8.19,2.83,13.67,8.52,16.43,3.08,1.06,6.18,1.59,9.26,1.59h5.37v-9.1c-4.89-.25-7.69-.9-8.46-1.97-.97-1.34-1.45-2.77-1.45-4.3v-5.21l-5.48-3.86h15.39Z" />
      <path d="M254.73,48.21h-9.9v-12.26h-13.26v12.26h-3.35v9.35h3.35v6.43c0,8.19,2.83,13.67,8.52,16.43,3.1,1.06,6.18,1.59,9.28,1.59h5.36v-9.1c-4.87-.25-7.69-.9-8.44-1.97-.97-1.34-1.45-2.77-1.45-4.3v-5.24l-5.45-3.83h15.34v-9.35Z" />
      <path d="M258.05,35.63v46.38h13.26v-46.38h-13.26Z" />
      <path d="M310.33,68.96v-.63c0-2.69-.22-4.96-.66-6.78-2.54-9.63-8.46-14.45-17.76-14.45-5.21.09-9.59,1.85-13.11,5.31-3.54,3.45-5.3,7.74-5.3,12.83,0,4.4,1.67,8.46,5.04,12.19,3.35,3.71,8.16,5.58,14.45,5.58,6.72,0,12.3-3.86,16.69-11.6v-.13h-11.92c-1.42,1.76-2.91,2.66-4.45,2.66h-.46c-1.17,0-2.41-.35-3.71-1.03-1.39-.69-2.45-1.97-3.19-3.82v-.13h24.39ZM285.81,61.13c.73-2.69,2.89-4.04,6.49-4.04,1.26,0,2.5.31,3.71.92,1.32,1.09,2,2.1,2,3.02v.09h-12.2Z" />
      <path d="M339.25,64.71c-1.63-1.5-4.96-2.94-10.01-4.3-3.52-.78-5.3-1.53-5.3-2.26.25-1.15,1.04-1.72,2.39-1.72h.82c1.48,0,3.3.31,5.48.92l4.54,1.26c2.89-5.08,4.33-7.74,4.33-7.96-4.92-2.64-9.76-3.96-14.53-3.96h-1.56c-.92,0-2.08.09-3.48.26-7.27,1.69-10.91,5.53-10.91,11.52,0,1.81.47,3.54,1.39,5.17,1.54,2.48,4.89,4.39,10.01,5.77,4.65.88,6.99,1.94,6.99,3.17,0,.88-.98,1.34-2.95,1.34h-.82c-3.79,0-7.55-1-11.28-2.99h-.13c-.13.03-1.76,2.5-4.9,7.43v.13c5.21,3.45,10.95,5.17,17.19,5.17h1c1,0,2.3-.09,3.91-.26,7.27-1.53,10.91-5.37,10.91-11.52,0-2.98-1.03-5.37-3.08-7.16Z" />
    </svg>
  );
}
