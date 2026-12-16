import { cn } from "@/lib/utils";

/**
 * Class recipes for the app UI.
 *
 * Screens used to repeat the same surface, type, and padding decisions as
 * one-off Tailwind and inline styles. New UI should start here, then compose
 * `Panel`, `Stat`, `Metric`, `Field`, `Button`, `Badge`, and `Input`.
 *
 * Radius, color, and motion come from the tokens in `src/app/globals.css`.
 * Card radius is `--radius-lg` (16px), matching Docs/design.md.
 */
export const ui = {
  panel:
    "rounded-lg border border-border-subtle bg-surface-raised text-text-primary",
  panelInset: "rounded-md bg-surface-mid text-text-primary",
  panelFlat: "rounded-lg bg-surface text-text-primary",
  panelInteractive:
    "card-interactive rounded-lg border border-border-subtle bg-surface-raised text-left text-text-primary transition-colors duration-fast ease-out-soft hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
  banner:
    "rounded-xl border border-accent/25 bg-[linear-gradient(135deg,var(--card-gradient-start),var(--card-gradient-mid))] text-text-primary",
  eyebrow:
    "text-[11px] font-semibold uppercase tracking-[0.06em] text-text-faint",
  title: "text-[15px] font-semibold tracking-[-0.01em] text-text-primary",
  sectionTitle:
    "text-[17px] font-semibold tracking-[-0.012em] text-text-primary",
  body: "text-[13px] leading-relaxed text-text-muted",
  statValue:
    "font-semibold tabular-nums tracking-[-0.03em] leading-none text-text-primary",
  statLabel: "text-[12px] font-medium text-text-secondary",
  statHint: "text-[11px] text-text-faint",
  rowAction:
    "btn-interactive flex w-full items-center gap-3 rounded-lg bg-surface-mid px-3 py-2.5 text-left text-[13px] font-medium text-text-secondary hover:bg-surface hover:text-text-primary focus-ring",
} as const;

const PADDING = {
  none: "",
  md: "p-md",
  lg: "p-lg",
  xl: "p-xl",
  "2xl": "p-2xl",
  "4xl": "p-4xl",
} as const;

export type PanelPadding = keyof typeof PADDING;
export type PanelTone = "default" | "danger" | "inset" | "flat";

/** One surface treatment. Extra classes win when they conflict (via `cn`). */
export function panelClass(options?: {
  padding?: PanelPadding;
  tone?: PanelTone;
  interactive?: boolean;
  className?: string;
}): string {
  const padding = PADDING[options?.padding ?? "xl"];
  const tone =
    options?.tone === "danger"
      ? "rounded-lg border border-error/20 bg-surface-raised text-text-primary"
      : options?.tone === "inset"
        ? ui.panelInset
        : options?.tone === "flat"
          ? ui.panelFlat
          : options?.interactive
            ? ui.panelInteractive
            : ui.panel;
  return cn(tone, padding, options?.className);
}
