/** Debounced preference writes: settings fire per keystroke, the server gets one write. */

export const PREFERENCES_PUSH_DELAY = 800;

export let preferencesPushTimer: ReturnType<typeof setTimeout> | null = null;

export function schedulePreferencesPush(run: () => void) {
  cancelPreferencesPush();
  preferencesPushTimer = setTimeout(() => {
    preferencesPushTimer = null;
    run();
  }, PREFERENCES_PUSH_DELAY);
}

export function cancelPreferencesPush() {
  if (preferencesPushTimer) {
    clearTimeout(preferencesPushTimer);
    preferencesPushTimer = null;
  }
}
