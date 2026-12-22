/**
 * Places a portaled menu against an anchor so it can escape overflow clipping
 * (modals, page scrollports) and still flip before it runs off the viewport.
 */

export interface AnchorRect {
  top: number;
  left: number;
  bottom: number;
  width: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface PlaceOverlayOptions {
  /** Preferred side. Flips when that side cannot hold a short menu. */
  prefer?: "top" | "bottom";
  /** Panel is at least as wide as the anchor. */
  matchWidth?: boolean;
  minWidth?: number;
  maxHeight?: number;
  /** Known height of the panel. Without it, a side is good enough at 160px. */
  contentHeight?: number;
  gap?: number;
  pad?: number;
}

export interface OverlayPlacement {
  left: number;
  top?: number;
  bottom?: number;
  width: number;
  maxHeight: number;
}

const DEFAULT_MAX = 240;
const DEFAULT_MIN = 180;
const DEFAULT_GAP = 8;
const DEFAULT_PAD = 8;
const FLIP_AT = 160;

export function placeAnchoredOverlay(
  anchor: AnchorRect,
  viewport: ViewportSize,
  options: PlaceOverlayOptions = {}
): OverlayPlacement {
  const prefer = options.prefer ?? "bottom";
  const gap = options.gap ?? DEFAULT_GAP;
  const pad = options.pad ?? DEFAULT_PAD;
  const cap = Math.max(0, options.maxHeight ?? DEFAULT_MAX);
  const availableWidth = Math.max(0, viewport.width - pad * 2);
  const desired = options.matchWidth
    ? Math.max(anchor.width, options.minWidth ?? 0)
    : Math.max(options.minWidth ?? DEFAULT_MIN, anchor.width);
  const width = availableWidth > 0 ? Math.min(desired, availableWidth) : desired;

  let left = anchor.left;
  if (left + width > viewport.width - pad) {
    left = viewport.width - pad - width;
  }
  if (left < pad) left = pad;

  const spaceBelow = Math.max(0, viewport.height - anchor.bottom - pad);
  const spaceAbove = Math.max(0, anchor.top - pad);
  const flipThreshold = Math.min(options.contentHeight ? options.contentHeight + gap : FLIP_AT, cap);
  const openUp =
    prefer === "top"
      ? spaceAbove >= flipThreshold || spaceAbove >= spaceBelow
      : spaceBelow < flipThreshold && spaceAbove > spaceBelow;

  const room = (openUp ? spaceAbove : spaceBelow) - gap;
  const maxHeight = Math.max(0, Math.min(cap, room));

  if (openUp) {
    return {
      left,
      bottom: viewport.height - anchor.top + gap,
      width,
      maxHeight,
    };
  }

  return {
    left,
    top: anchor.bottom + gap,
    width,
    maxHeight,
  };
}
