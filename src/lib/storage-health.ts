/**
 * Whether local storage is still accepting writes.
 *
 * The persisted store and the offline sync queue both live in localStorage. A
 * write that hits the quota used to be swallowed (sync queue) or thrown out of
 * the store's `set` (persist middleware), so the app either failed actions or
 * looked fine while nothing would survive a restart. Writers report here
 * instead, and the sync badge tells the user.
 */

export type StorageHealth = "ok" | "full";

type Listener = (health: StorageHealth) => void;

let health: StorageHealth = "ok";
const listeners = new Set<Listener>();

export function getStorageHealth(): StorageHealth {
  return health;
}

export function reportStorageWrite(ok: boolean): void {
  const next: StorageHealth = ok ? "ok" : "full";
  if (next === health) return;
  health = next;
  listeners.forEach((listener) => listener(health));
}

export function subscribeStorageHealth(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True for the errors browsers throw when localStorage is out of room. */
export function isQuotaError(error: unknown): boolean {
  if (!(error instanceof Error) && !(typeof DOMException !== "undefined" && error instanceof DOMException)) {
    return false;
  }
  const { name } = error as { name?: string };
  return name === "QuotaExceededError" || name === "NS_ERROR_DOM_QUOTA_REACHED";
}
