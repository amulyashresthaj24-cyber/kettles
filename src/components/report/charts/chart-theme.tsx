"use client";

import { formatDuration } from "@/lib/format";

export const TICK_STYLE = { fill: "var(--text-faint)", fontSize: 10 } as const;
export const GRID_STROKE = "var(--border-subtle)";
export const CURSOR_FILL = { fill: "var(--surface-mid)", opacity: 0.45 } as const;

export const INK = "var(--lcd-ink)";
export const HATCH = "url(#lcd-hatch)";
/** Ink cut into rows, so a bar reads as a stack of lit segments. */
export const SEGMENTS = "url(#lcd-segments)";
export const SLICE_FILLS = [
  INK, HATCH, "url(#lcd-dots)",
  "color-mix(in srgb, var(--lcd-ink) 45%, var(--lcd-screen))",
  "url(#lcd-cross)", "var(--lcd-screen)",
];

export function ChartPatterns() {
  return (
    <svg width="0" height="0" aria-hidden="true" className="absolute pointer-events-none">
      <defs>
        <pattern id="lcd-segments" width="8" height="8" patternUnits="userSpaceOnUse">
          <rect width="8" height="6" fill={INK} />
        </pattern>
        <pattern id="lcd-hatch" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M-1 1L1 -1M0 6L6 0M5 7L7 5" stroke={INK} />
        </pattern>
        <pattern id="lcd-dots" width="6" height="6" patternUnits="userSpaceOnUse">
          <rect x="2" y="2" width="2" height="2" fill={INK} />
        </pattern>
        <pattern id="lcd-cross" width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 6L6 0M0 0L6 6" stroke={INK} />
        </pattern>
      </defs>
    </svg>
  );
}

export function PatternSwatch({ fill, className = "h-3 w-3 shrink-0" }: { fill: string; className?: string }) {
  return (
    <svg aria-hidden="true" className={className}>
      <rect width="100%" height="100%" fill={fill} stroke={INK} />
    </svg>
  );
}

/** Axis formatter for values stored in seconds. */
export function hoursTick(v: number): string {
  const h = v / 3600;
  if (h === 0) return "0h";
  return h >= 10 || Number.isInteger(h) ? `${Math.round(h)}h` : `${h.toFixed(1)}h`;
}

interface TooltipEntry {
  name?: string | number;
  value?: string | number;
  color?: string;
  payload?: { analogFill?: string };
  dataKey?: string | number;
}

export interface DurationTooltipProps {
  analog?: boolean;
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string | number;
}

/** Recharts tooltip for series whose values are seconds. */
export function DurationTooltip({ active, payload, label, analog }: DurationTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const entries = payload.filter((p) => typeof p.value === "number" && p.value > 0);
  if (entries.length === 0) return null;
  const total = entries.reduce((a, p) => a + (p.value as number), 0);
  return (
    <div className="rounded-md border border-border bg-surface-raised px-3 py-2 shadow-elevation-2">
      {label !== undefined && (
        <div className="text-[11px] font-medium text-text-muted mb-1">{label}</div>
      )}
      {entries.map((p, i) => (
        <div key={i} className="flex items-center gap-2 text-[12px] text-text-primary">
          {analog ? <PatternSwatch fill={p.payload?.analogFill ?? p.color ?? INK} /> : <span
            className="w-2 h-2 rounded-full shrink-0"
            style={{ backgroundColor: p.color }}
          />}
          <span className="text-text-secondary">{p.name}</span>
          <span className="ml-auto pl-3 tabular-nums font-medium">
            {formatDuration(p.value as number)}
          </span>
        </div>
      ))}
      {entries.length > 1 && (
        <div className="flex items-center gap-2 text-[12px] text-text-primary mt-1 pt-1 border-t border-border-subtle">
          <span className="text-text-secondary">Total</span>
          <span className="ml-auto pl-3 tabular-nums font-semibold">
            {formatDuration(total)}
          </span>
        </div>
      )}
    </div>
  );
}
