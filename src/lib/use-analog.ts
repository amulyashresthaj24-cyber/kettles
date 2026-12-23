"use client";

import { useSyncExternalStore } from "react";
import { readAnalog, readCatTucked, readStill, subscribeDisplay } from "../../public/pet/display";
export { resolvePetMascot, setAnalog, setCatTucked, setStill } from "../../public/pet/display";

export function useAnalog() {
  return useSyncExternalStore(subscribeDisplay, readAnalog, () => false);
}

/** Whether the sidebar cat is tucked away. */
export function useCatTucked() {
  return useSyncExternalStore(subscribeDisplay, readCatTucked, () => false);
}

/** Whether Analog's kettle should hold still. */
export function useStill() {
  return useSyncExternalStore(subscribeDisplay, readStill, () => false);
}

function subscribeTheme(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

/** Night is Analog's name for the dark theme: pale ink on a dark screen. */
export function useNight() {
  return useSyncExternalStore(subscribeTheme, () => document.documentElement.dataset.theme === "dark", () => true);
}
