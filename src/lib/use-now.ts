"use client";

import { useEffect, useState } from "react";

/**
 * The current time, refreshed every `intervalMs` while `enabled`.
 *
 * Only the component that calls this re-renders on each tick. Call it in the
 * leaf that shows the clock, never in a page: a page-level tick reconciles the
 * whole page every second, which is what made the timer screen lag.
 *
 * The interval stops while the window is hidden (nothing is on screen to
 * update) and the value catches up the moment it is visible again. Compute
 * elapsed time from timestamps against this value, never by counting ticks.
 */
export function useNow(intervalMs = 1000, enabled = true): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!enabled) return;
    let id: number | null = null;
    const start = () => {
      if (id === null) id = window.setInterval(() => setNow(Date.now()), intervalMs);
    };
    const stop = () => {
      if (id !== null) {
        window.clearInterval(id);
        id = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        stop();
        return;
      }
      setNow(Date.now());
      start();
    };

    setNow(Date.now());
    if (document.visibilityState !== "hidden") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs, enabled]);

  return now;
}
