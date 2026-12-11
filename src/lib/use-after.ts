"use client";

import { useEffect, useState } from "react";

/**
 * True once `ms` have passed while `active` stays true; false again when it
 * stops. For "this is taking longer than usual" hints on loaders, so a wait
 * that never ends is never silent.
 */
export function useAfter(ms: number, active = true): boolean {
  const [elapsed, setElapsed] = useState(false);
  useEffect(() => {
    setElapsed(false);
    if (!active) return;
    const id = window.setTimeout(() => setElapsed(true), ms);
    return () => window.clearTimeout(id);
  }, [ms, active]);
  return elapsed;
}
