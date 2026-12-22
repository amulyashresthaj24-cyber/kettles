"use client";

import { useEffect, useRef } from "react";
import { isOverlayOpen, isTypingTarget } from "./key-events";
import { goToHref } from "./shortcuts";

/** How long G waits for the second key. */
const SEQUENCE_MS = 1200;

export interface AppShortcutHandlers {
  togglePalette: () => void;
  openPalette: () => void;
  newTask: () => void;
  openHelp: () => void;
  toggleSidebar: () => void;
  goTo: (href: string) => void;
}

/**
 * Shortcuts that work on every screen. Bound in the capture phase so the second
 * key of a G sequence is used up here: G then F opens the timer, and must not
 * also reach the timer page, where F finishes the session.
 */
export function useAppShortcuts(enabled: boolean, handlers: AppShortcutHandlers) {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    if (!enabled) return;
    let waitingUntil = 0;

    const onKey = (event: KeyboardEvent) => {
      const act = latest.current;
      const consume = () => {
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      const key = event.key.toLowerCase();

      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey) {
        waitingUntil = 0;
        if (key === "k") {
          consume();
          act.togglePalette();
        } else if (key === ",") {
          consume();
          act.goTo("/settings");
        } else if (key === "n" && !isOverlayOpen()) {
          consume();
          act.newTask();
        }
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat) return;
      if (isTypingTarget(event.target) || isOverlayOpen()) return;

      if (waitingUntil > 0 && key !== "shift") {
        const inTime = performance.now() < waitingUntil;
        waitingUntil = 0;
        const href = inTime ? goToHref(key) : undefined;
        if (href) {
          consume();
          act.goTo(href);
          return;
        }
      }

      if (key === "g" && !event.shiftKey) {
        consume();
        waitingUntil = performance.now() + SEQUENCE_MS;
      } else if (key === "c" && !event.shiftKey) {
        consume();
        act.newTask();
      } else if (key === "/") {
        consume();
        act.openPalette();
      } else if (key === "?") {
        consume();
        act.openHelp();
      } else if (key === "[") {
        consume();
        act.toggleSidebar();
      }
    };

    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [enabled]);
}
