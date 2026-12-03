"use client";

import { useSyncExternalStore } from "react";

const STORAGE_KEY = "flowmate-analog";
const THEME_EVENT = "flowmate-theme-changed";

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) notify();
  };
  window.addEventListener(THEME_EVENT, notify);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, notify);
    window.removeEventListener("storage", onStorage);
  };
}

export function useAnalog() {
  return useSyncExternalStore(subscribe, () => localStorage.getItem(STORAGE_KEY) === "on", () => false);
}

export function setAnalog(enabled: boolean) {
  if (enabled) localStorage.setItem(STORAGE_KEY, "on");
  else localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(THEME_EVENT));
}
