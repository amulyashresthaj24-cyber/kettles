/** Defaults the store starts from and resets to. */

import type { UserPreferences } from "../types";

/**
 * Single source of defaults. Previously the initial state and setPreferences
 * each declared their own copy, and they had already drifted — setPreferences
 * omitted alarmSound, so changing any preference silently dropped it.
 */
export const DEFAULT_PREFERENCES: UserPreferences = {
  /** 0 = open-ended (count up from zero). Only apply when user sets a real default. */
  defaultFocusDuration: 0,
  weeklyTargetHours: 40,
  whistleSoundEnabled: true,
  alarmSound: "kettle",
  autoBreakEnabled: false,
  autoPauseOnIdleEnabled: true,
  activeMascot: "kettle",
  analogMascot: "cat",
  mascotAnimationFrequency: "normal",
  mascotDefaultAnimation: "waiting",
  petBreakRemindersEnabled: false,
  petBreakIntervalMinutes: 45,
  petCustomRemindersEnabled: false,
  petCustomReminders: [],
  petNotesIntegrationEnabled: false,
  petIntelligenceEnabled: true,
  agentFinishCelebrationEnabled: true,
  agentTrackingEnabled: true,
  idleThresholdMinutes: 5,
  appUsageTrackingEnabled: false,
  browserSiteTrackingEnabled: false,
  gameModeEnabled: false,
  gameRewardToastsEnabled: true,
};
