import type { PersistStorage, StorageValue } from "zustand/middleware";
import { reportStorageWrite } from "./storage-health";

/**
 * Storage for zustand's persist middleware that is cheap to call on every `set`.
 *
 * The middleware writes after every `set`, whatever changed. With the default
 * storage that meant stringifying every persisted session and writing it to
 * localStorage synchronously, on the main thread, for a loading flag or a
 * selection change. And when storage was full the write threw out of `set`
 * itself, so the action that called it failed after the screen had changed.
 *
 * This storage:
 * - skips the write when no persisted field changed (compared by reference;
 *   the store replaces arrays and objects rather than mutating them),
 * - coalesces a burst of changes into one write `delayMs` later,
 * - writes immediately before the page is hidden or unloaded, so a closed
 *   window or a killed tab keeps the last state,
 * - never throws; a failed write is reported to storage-health.
 */
export function createDeferredStorage<S>(delayMs = 250): PersistStorage<S> & { flush: () => void } {
  let pending: { name: string; value: StorageValue<S> } | null = null;
  let lastQueued: StorageValue<S> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let listening = false;

  const flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (!pending) return;
    const { name, value } = pending;
    pending = null;
    try {
      localStorage.setItem(name, JSON.stringify(value));
      reportStorageWrite(true);
    } catch (error) {
      console.warn("[store] could not persist state:", error);
      reportStorageWrite(false);
    }
  };

  const listen = () => {
    if (listening || typeof window === "undefined") return;
    listening = true;
    window.addEventListener("pagehide", flush);
    window.addEventListener("beforeunload", flush);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
  };

  return {
    flush,
    getItem: (name) => {
      try {
        const raw = localStorage.getItem(name);
        return raw ? (JSON.parse(raw) as StorageValue<S>) : null;
      } catch {
        return null;
      }
    },
    setItem: (name, value) => {
      if (lastQueued && lastQueued.version === value.version && sameFields(lastQueued.state, value.state)) {
        return;
      }
      lastQueued = value;
      pending = { name, value };
      listen();
      if (!timer) timer = setTimeout(flush, delayMs);
    },
    removeItem: (name) => {
      if (pending?.name === name) pending = null;
      lastQueued = null;
      try {
        localStorage.removeItem(name);
      } catch {
        // Unavailable storage has nothing to remove.
      }
    },
  };
}

function sameFields<S>(a: S, b: S): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const aKeys = Object.keys(a as object);
  const bKeys = Object.keys(b as object);
  if (aKeys.length !== bKeys.length) return false;
  return aKeys.every(
    (key) => (a as Record<string, unknown>)[key] === (b as Record<string, unknown>)[key]
  );
}
