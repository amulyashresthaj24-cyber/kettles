/** Preferences and the profile row that carries them across devices. */

import { api } from "../../supabase";
import { cancelPreferencesPush, schedulePreferencesPush } from "../preferences-push";
import type { GetState, SetState, State } from "../types";
import { DEFAULT_PREFERENCES } from "../defaults";

export type PreferencesSlice = Pick<
  State,
  | "setPreferences"
  | "flushPreferences"
  | "loadProfile"
  | "saveProfile"
>;

export const createPreferencesSlice = (set: SetState, get: GetState): PreferencesSlice => ({
  setPreferences: (patch) => {
    set({
      preferences: { ...DEFAULT_PREFERENCES, ...(get().preferences ?? {}), ...patch },
      // Date.now() only has millisecond granularity. Two edits inside one tick
      // would share a stamp, and flushPreferences' `> stamp` check would then
      // clear the dirty flag for an edit it never pushed — a silently lost
      // setting. Force the stamp strictly upward instead.
      preferencesUpdatedAt: Math.max(Date.now(), (get().preferencesUpdatedAt ?? 0) + 1),
      preferencesDirty: true,
    });
    // Settings fires this per keystroke (weekly target is a number input), so
    // coalesce rather than issuing a write per character.
    schedulePreferencesPush(() => {
      void get().flushPreferences();
    });
    if (patch.gameModeEnabled === true && !get().characterLoaded) {
      void get().loadCharacter();
    }
  },

  flushPreferences: async () => {
    cancelPreferencesPush();
    if (!get().preferencesDirty) return;

    const preferences = get().preferences;
    if (!preferences) return;
    const stamp = get().preferencesUpdatedAt ?? Date.now();

    try {
      const profile = await api.profile.upsert({
        preferences,
        preferencesUpdatedAt: stamp,
      });
      // Only clear the flag if no newer edit landed while the write was in
      // flight — otherwise that edit would never be pushed.
      set({
        profile,
        profileLoaded: true,
        preferencesDirty: (get().preferencesUpdatedAt ?? 0) > stamp,
      });
    } catch (error) {
      console.error("Failed to sync preferences:", error);
      // Stays dirty. Retried on the next edit or the next loadProfile.
    }
  },

  loadProfile: async () => {
    try {
      const profile = await api.profile.get();
      set({ profile, profileLoaded: true });

      // Reconcile preferences. localStorage stays the synchronous source so the
      // timer has a value on first paint; the server only overrides it when it
      // is genuinely newer. Whole-object last-write-wins: an offline edit on one
      // device loses to a later edit on another. Acceptable for alarm sounds and
      // mascot settings; it would not be for time entries.
      const remoteAt = profile?.preferencesUpdatedAt ?? 0;
      const localAt = get().preferencesUpdatedAt ?? 0;

      if (profile?.preferences && remoteAt > localAt) {
        set({
          preferences: { ...DEFAULT_PREFERENCES, ...profile.preferences },
          preferencesUpdatedAt: remoteAt,
          preferencesDirty: false,
        });
      } else if (get().preferencesDirty || localAt > remoteAt) {
        // Local is ahead, or an earlier push failed. Retry now.
        void get().flushPreferences();
      }

      if (get().preferences?.gameModeEnabled && !get().characterLoaded) {
        void get().loadCharacter();
      }

      return profile;
    } catch (error) {
      console.error("Failed to load profile:", error);
      // profileLoaded stays false so callers can tell "no profile yet" (null)
      // apart from "we could not find out" and avoid acting on a failed read.
      return null;
    }
  },

  saveProfile: async (patch) => {
    // A caller that writes preferences directly (onboarding) satisfies any
    // pending push. Cancel it *before* the await: a debounced flush firing
    // mid-write is a second in-flight upsert, and whichever lands last wins on
    // the server regardless of which carried the newer values.
    const writesPreferences = patch.preferences !== undefined;
    const stamp = patch.preferencesUpdatedAt ?? Date.now();
    if (writesPreferences) cancelPreferencesPush();

    const profile = await api.profile.upsert(patch);
    set({ profile, profileLoaded: true });

    if (writesPreferences) {
      cancelPreferencesPush();
      set({
        preferencesUpdatedAt: Math.max(get().preferencesUpdatedAt ?? 0, stamp),
        // Only clear the flag if no newer edit landed while this write was in
        // flight — same guard as flushPreferences, or that edit never ships.
        preferencesDirty: (get().preferencesUpdatedAt ?? 0) > stamp,
      });
    }
    return profile;
  },
});
