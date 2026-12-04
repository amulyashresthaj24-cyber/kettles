"use client";

import { useSyncExternalStore } from "react";
import { readAnalog, subscribeDisplay } from "../../public/pet/display";
export { resolvePetMascot, setAnalog } from "../../public/pet/display";

export function useAnalog() {
  return useSyncExternalStore(subscribeDisplay, readAnalog, () => false);
}
