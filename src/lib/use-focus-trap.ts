"use client";

import * as React from "react";

const FOCUSABLE =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

function isVisible(el: HTMLElement): boolean {
  if (el === document.activeElement) return true;
  // position:fixed menus report a null offsetParent, so a portaled list
  // would otherwise drop out of the tab cycle.
  if (el.closest("[data-anchored-overlay]")) return el.getClientRects().length > 0;
  return el.offsetParent !== null;
}

/** Menus portaled to body still belong to the dialog that opened them. */
function overlaysFor(container: HTMLElement): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-anchored-overlay]")).filter(
    (overlay) => {
      const anchorId = overlay.getAttribute("data-anchor-id");
      if (!anchorId) return false;
      const anchor = document.querySelector(`[data-overlay-anchor="${CSS.escape(anchorId)}"]`);
      return !!anchor && container.contains(anchor);
    }
  );
}

function isInsideTrap(container: HTMLElement, node: Node | null): boolean {
  if (!node) return false;
  if (container.contains(node)) return true;
  const host = node instanceof Element ? node : node.parentElement;
  const overlay = host?.closest("[data-anchored-overlay]");
  if (!overlay) return false;
  return overlaysFor(container).includes(overlay as HTMLElement);
}

function focusableItems(container: HTMLElement): HTMLElement[] {
  const items = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(isVisible);
  for (const overlay of overlaysFor(container)) {
    const anchorId = overlay.getAttribute("data-anchor-id");
    const anchor = anchorId
      ? document.querySelector(`[data-overlay-anchor="${CSS.escape(anchorId)}"]`)
      : null;
    const extra = Array.from(overlay.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(isVisible);
    const index = anchor
      ? items.findIndex((el) => el === anchor || anchor.contains(el))
      : -1;
    items.splice(index === -1 ? items.length : index + 1, 0, ...extra);
  }
  return items;
}

/** Open traps, oldest first. Only the top one answers Escape and Tab. */
const openTraps: symbol[] = [];

interface FocusTrapOptions {
  /** Usually the dialog's `open` flag. */
  active: boolean;
  /** The element to confine focus within. */
  containerRef: React.RefObject<HTMLElement>;
  /** Called on Escape. Omit to opt out of Escape handling. */
  onEscape?: () => void;
  /** Focused on activation; otherwise the first focusable child wins. */
  initialFocusRef?: React.RefObject<HTMLElement>;
}

/**
 * Confine Tab within a container, focus into it on open, and return focus to
 * the trigger on close.
 *
 * Every dialog in the app leaked Tab into the page behind its backdrop —
 * ui/modal.tsx and the six bespoke modals alike. Extracted so the ones with
 * custom chrome get the behaviour without being restructured to fit Modal.
 */
export function useFocusTrap({
  active,
  containerRef,
  onEscape,
  initialFocusRef,
}: FocusTrapOptions) {
  const restoreFocusTo = React.useRef<HTMLElement | null>(null);
  const trapId = React.useRef(Symbol("focus-trap"));

  // A confirm over a side panel used to close both on one Escape.
  React.useEffect(() => {
    if (!active) return;
    const id = trapId.current;
    openTraps.push(id);
    return () => {
      openTraps.splice(openTraps.indexOf(id), 1);
    };
  }, [active]);

  React.useEffect(() => {
    if (!active) return;
    restoreFocusTo.current = document.activeElement as HTMLElement | null;

    // The panel can mount a frame after `active` flips. Trying only once left
    // focus on the page behind, with the dialog's keys doing nothing.
    let raf = 0;
    let tries = 0;
    const takeFocus = () => {
      const container = containerRef.current;
      if (!container) {
        if ((tries += 1) < 30) raf = window.requestAnimationFrame(takeFocus);
        return;
      }
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus();
        return;
      }
      if (container.contains(document.activeElement)) return; // autoFocus got there first
      container.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    };
    raf = window.requestAnimationFrame(takeFocus);

    return () => {
      window.cancelAnimationFrame(raf);
      const target = restoreFocusTo.current;
      if (target && target !== document.body && target.isConnected) {
        target.focus();
        return;
      }
      // Opened by a shortcut, so nothing to go back to. Still let go of the
      // field: it stays on screen through the exit animation, and Enter typed
      // then would submit a form the user has just closed.
      const held = document.activeElement;
      if (held instanceof HTMLElement && held.closest('[role="dialog"]')) held.blur();
    };
  }, [active, containerRef, initialFocusRef]);

  React.useEffect(() => {
    if (!active) return;

    const onKey = (e: KeyboardEvent) => {
      if (openTraps[openTraps.length - 1] !== trapId.current) return;
      if (e.key === "Escape") {
        e.preventDefault(); // spent here: the page under the dialog must not act on it too
        onEscape?.();
        return;
      }
      if (e.key !== "Tab") return;

      const container = containerRef.current;
      if (!container) return;

      const items = focusableItems(container);

      if (items.length === 0) return;

      const first = items[0];
      const last = items[items.length - 1];
      const activeEl = document.activeElement;

      // Also pulls focus back in if it has already escaped the container.
      // Portaled menus anchored inside the dialog count as inside.
      if (!isInsideTrap(container, activeEl)) {
        e.preventDefault();
        first.focus();
        return;
      }
      if (e.shiftKey && activeEl === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && activeEl === last) {
        e.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, containerRef, onEscape]);
}
