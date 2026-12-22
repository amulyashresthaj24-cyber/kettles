"use client";

import { useSyncExternalStore } from "react";

export type Display = "day" | "night";

/** Separate from the app's own theme, which defaults every new visitor to dark. */
export const DISPLAY_KEY = "kettles-site-display";
const EVENT = "kettles-site-display-changed";

function read(): Display {
  try {
    return localStorage.getItem(DISPLAY_KEY) === "night" ? "night" : "day";
  } catch {
    return "day";
  }
}

function subscribe(notify: () => void) {
  window.addEventListener(EVENT, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(EVENT, notify);
    window.removeEventListener("storage", notify);
  };
}

export function setDisplay(next: Display) {
  try {
    localStorage.setItem(DISPLAY_KEY, next);
  } catch {
    // Storage blocked: nothing to remember, and the page stays on Day.
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useDisplay(): Display {
  return useSyncExternalStore(subscribe, read, () => "day");
}

/** Runs before first paint, so a saved Night choice never flashes Day. */
export const DISPLAY_SCRIPT = `try{if(localStorage.getItem("${DISPLAY_KEY}")==="night")document.currentScript.parentElement.dataset.display="night"}catch(e){}`;
