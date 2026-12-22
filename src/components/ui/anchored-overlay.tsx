"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { placeAnchoredOverlay, type PlaceOverlayOptions } from "@/lib/anchored-overlay";

interface AnchoredOverlayProps extends PlaceOverlayOptions {
  open: boolean;
  anchorRef?: React.RefObject<HTMLElement | null>;
  /** Opens at a point instead of an element, for right-click menus. */
  point?: { x: number; y: number };
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  /** Drop the default 4px padding when the panel draws its own. */
  padded?: boolean;
}

/**
 * Menu surface rendered on document.body. Absolute menus inside a modal or
 * the page scroller were clipped, and a z-dropdown under a modal never
 * showed. This sits on --z-popover, between the dialog and the toasts.
 */
export function AnchoredOverlay({
  open,
  anchorRef,
  point,
  onClose,
  children,
  className,
  padded = true,
  ...options
}: AnchoredOverlayProps) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const reactId = React.useId();
  const [style, setStyle] = React.useState<React.CSSProperties | null>(null);
  const x = point?.x;
  const y = point?.y;
  const onCloseRef = React.useRef(onClose);
  const optionsRef = React.useRef(options);
  onCloseRef.current = onClose;
  optionsRef.current = options;

  React.useLayoutEffect(() => {
    if (!open) {
      setStyle(null);
      return;
    }
    const anchor = anchorRef?.current ?? null;
    const atPoint = x !== undefined && y !== undefined;
    if (!anchor && !atPoint) return;
    anchor?.setAttribute("data-overlay-anchor", reactId);

    const update = () => {
      const node = anchorRef?.current;
      if (!node && !atPoint) return;
      const rect = atPoint
        ? { top: y, left: x, bottom: y, width: 0 }
        : node!.getBoundingClientRect();
      const place = placeAnchoredOverlay(
        { top: rect.top, left: rect.left, bottom: rect.bottom, width: rect.width },
        { width: window.innerWidth, height: window.innerHeight },
        optionsRef.current
      );
      setStyle({
        position: "fixed",
        zIndex: "var(--z-popover)",
        left: place.left,
        top: place.top,
        bottom: place.bottom,
        width: place.width,
        maxHeight: place.maxHeight,
        // Grows out of whatever opened it.
        transformOrigin: place.bottom === undefined ? "top left" : "bottom left",
      });
    };

    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      anchor?.removeAttribute("data-overlay-anchor");
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, anchorRef, reactId, x, y]);

  React.useEffect(() => {
    if (!open) return;
    const openedAt = performance.now();
    // Click, not mousedown: closing on press unmounts the option before its
    // click handler runs, so a menu inside a dialog could never commit.
    const onPointer = (event: MouseEvent) => {
      // React renders before the opening click has finished bubbling, so that
      // same click arrives here and would close the menu it just opened.
      if (event.timeStamp <= openedAt) return;
      const target = event.target as Node;
      if (anchorRef?.current?.contains(target)) return;
      if (panelRef.current?.contains(target)) return;
      // A menu opened from inside this panel lives beside it in the body.
      if (target instanceof Element && target.closest("[data-anchored-overlay]")) return;
      onCloseRef.current();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const open = document.querySelectorAll("[data-anchored-overlay]");
      if (open[open.length - 1] !== panelRef.current) return;
      event.preventDefault();
      event.stopPropagation();
      anchorRef?.current?.focus();
      onCloseRef.current();
    };
    document.addEventListener("click", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, anchorRef]);

  if (!open || !style || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={panelRef}
      data-anchored-overlay=""
      data-anchor-id={reactId}
      style={style}
      className={cn(
        "overflow-y-auto rounded-lg border border-border bg-surface-raised shadow-elevation-3 animate-dropdown-in",
        padded && "p-1",
        className
      )}
    >
      {children}
    </div>,
    document.body
  );
}
