/**
 * Clear local cache wipes the persisted store, including preferences that have
 * not reached the server. Save those first, and refuse the wipe if they are
 * still unsaved — the same rule sign-out already uses.
 */

export async function preferencesSavedBeforeLocalReset(
  flush: () => Promise<void>,
  dirty: () => boolean
): Promise<boolean> {
  await flush();
  return !dirty();
}
