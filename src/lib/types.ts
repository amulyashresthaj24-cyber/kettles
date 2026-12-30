export type Urgency = "urgent" | "high" | "normal" | "low";
export type TaskStatus = "todo" | "doing" | "done";
export type ProjectColor = string;
export type ProjectStatus = "active" | "paused" | "completed" | "archived";
export type SessionState = "running" | "paused" | "finishing" | "confirmed" | "draft" | "discarded";

export interface SessionNote {
  id: string;
  timestamp: number;
  text: string;
}

/** How a session's time got into the ledger. */
export type SessionSource = "timer" | "manual" | "idle_recovery" | "agent_run";

/** A stretch of a session an AI agent was demonstrably working through. */
export interface AgentSegment {
  runId: string;
  agent: string; // "claude-code" | "codex" | "cursor" | "grok" | ...
  label?: string; // "refactor sync-engine"
  startedAt: number;
  endedAt?: number;
  status: "running" | "ok" | "error" | "cancelled" | "stale";
}

/**
 * An unresolved gap between the moment the OS stopped seeing input and the
 * moment the user came back.
 */
export interface IdleRecovery {
  id: string;
  /** When the idle threshold was crossed. */
  detectedAt: number;
  /** When input actually stopped — `detectedAt` minus the idle duration. */
  idleStartedAt: number;
  /** When input resumed. Absent while the user is still away. */
  returnedAt?: number;
  /** Idle seconds observed at detection. */
  idleSeconds: number;
  status: "pending" | "trimmed" | "counted" | "drafted" | "finished";
}

export type IdleRecoveryAction =
  | "resume_trimmed"
  | "count_as_work"
  | "save_as_draft"
  | "finish_at_idle";

export interface PetCustomReminder {
  id: string;
  text: string;
  time: string;
  active: boolean;
  /** days: 0 (Sun) – 6 (Sat); omitted/empty = every day. */
  days?: number[];
}

/**
 * User-tunable settings. Stored as one JSONB blob on `user_profiles` and cached
 * in localStorage, so adding a field here needs no migration.
 */
export interface UserPreferences {
  /** 0 = open-ended (count up from zero). Only apply when the user sets a real default. */
  defaultFocusDuration: number;
  weeklyTargetHours?: number;
  whistleSoundEnabled: boolean;
  alarmSound?: string;
  autoBreakEnabled: boolean;
  autoPauseOnIdleEnabled: boolean;
  /**
   * "kettle" = default male mascot. "sprite2" is a legacy persisted alias for
   * "female". "custom" renders a user-uploaded v1 atlas — the image itself
   * lives under its own localStorage key, never here (see mascot-custom.ts).
   */
  activeMascot?: "kettle" | "sprite2" | "female" | "custom";
  /** Choose the cat or keep the usual mascot while Analog is enabled. */
  analogMascot?: "cat" | "usual";
  /** How often the mascot plays a spontaneous idle gesture. */
  mascotAnimationFrequency?: "off" | "calm" | "normal" | "lively";
  /** Looping animation the mascot rests in (state name from pet.config.json). */
  mascotDefaultAnimation?: string;
  petBreakRemindersEnabled?: boolean;
  petBreakIntervalMinutes?: number;
  petCustomRemindersEnabled?: boolean;
  petCustomReminders?: PetCustomReminder[];
  petNotesIntegrationEnabled?: boolean;
  /** Proactive pet interventions (estimate overrun, missing rate). Defaults on. */
  petIntelligenceEnabled?: boolean;
  /** Pet jump + cue when a tracked AI agent run finishes. Defaults on. */
  agentFinishCelebrationEnabled?: boolean;
  /**
   * Record AI agent work on sessions and drafts. Defaults on.
   * Idle suppression still follows the desktop bridge when this is off.
   */
  agentTrackingEnabled?: boolean;
  /** Minutes without input before the timer auto-pauses. Floored at 30s. */
  idleThresholdMinutes?: number;
  /**
   * Desktop-only. When on, the shell records the focused app executable
   * while a timer session is running. Stored locally, never billed.
   */
  appUsageTrackingEnabled?: boolean;
  /**
   * Desktop-only, and only while app usage tracking is on. Browser spans
   * include the hostname reported by the companion extension. Local only.
   */
  browserSiteTrackingEnabled?: boolean;
  /**
   * Optional Habitica-inspired RPG side mode. Off by default so the core
   * ledger stays calm; turning it off hides RPG UI without deleting progress.
   */
  gameModeEnabled?: boolean;
  /** Subtle reward toast on task/session XP & Gold gains when Game Mode is on. */
  gameRewardToastsEnabled?: boolean;
}

/** Per-user profile + onboarding state (`user_profiles` table). One row per user. */
export interface UserProfile {
  userId: string;
  fullName?: string;
  avatarUrl?: string;
  /**
   * Whatever was last written — may be a subset of UserPreferences, since older
   * rows predate later fields. Merge over defaults before use.
   */
  preferences?: Partial<UserPreferences>;
  /** Last preference edit (ms). Drives last-write-wins across devices. */
  preferencesUpdatedAt?: number;
  onboardingCompleted: boolean;
  onboardingCompletedAt?: number;
}

/** Fields an onboarding/settings write may set. `userId` is taken from the session. */
export type UserProfilePatch = Partial<Omit<UserProfile, "userId">>;

/**
 * Google Calendar connection status as the client is allowed to see it.
 * Deliberately carries no tokens — `google_calendar_connections` denies all
 * access to `authenticated`, and only the edge function reads the real row.
 */
export interface GoogleCalendarConnection {
  connected: boolean;
  googleAccountEmail?: string;
  connectedAt?: number;
  /** Set when Google reported invalid_grant — the user revoked access. */
  revokedAt?: number;
  lastSyncedAt?: number;
  /** Empty = primary calendar only. */
  selectedCalendarIds: string[];
}

/** One entry from the user's Google calendar list, for the picker in Settings. */
export interface GoogleCalendarListEntry {
  id: string;
  summary: string;
  primary?: boolean;
  /** Google's per-calendar colour. Advisory — the overlay uses its own token. */
  backgroundColor?: string;
}

/**
 * A Google event normalized for the calendar views. Read-only: nothing in
 * Kettles ever writes these back.
 */
export interface GoogleCalendarEvent {
  id: string;
  calendarId: string;
  title: string;
  /**
   * ms epoch. For timed events this is exact.
   *
   * For all-day events it is UTC midnight, which is NOT the same instant as
   * the viewer's midnight — resolve `startDate` instead. The server cannot do
   * this conversion: it has no idea what timezone the browser is in, and
   * picking its own would put an all-day event on the wrong day for anyone
   * west of UTC.
   */
  startsAt: number;
  endsAt: number;
  allDay: boolean;
  /** `YYYY-MM-DD`, all-day events only. Authoritative — build local midnight from this. */
  startDate?: string;
  /** `YYYY-MM-DD`, all-day events only. Exclusive, per Google: it is the day *after* the event. */
  endDate?: string;
  location?: string;
  /** Google's `htmlLink` — opens the event in Google Calendar. */
  url?: string;
  /** "accepted" | "declined" | "tentative" | "needsAction", when known. */
  responseStatus?: string;
}

export interface Client {
  id: string;
  name: string;
  hourlyRate: number;
  email?: string | null;
  phone?: string | null;
  company?: string | null;
  notes?: string | null;
  createdAt?: number;
  updatedAt?: number;
}

export interface Project {
  id: string;
  name: string;
  /** `null` on update clears the description. */
  description?: string | null;
  /** Assigned client id. Omit/undefined = unassigned; `null` on update clears the link. */
  clientId?: string | null;
  color: ProjectColor;
  icon?: string;
  /**
   * Private storage path for an uploaded logo (`{userId}/{projectId}.webp`).
   * `null` on update removes it. Surfaces fall back to `icon` when this is absent.
   */
  logoPath?: string | null;
  billable: boolean;
  /** Project hourly rate in USD. Preferred over client rate for earnings. `null` clears it. */
  hourlyRate?: number | null;
  /**
   * Inclusive local calendar day (`YYYY-MM-DD`) through which this project
   * has already been invoiced. Sessions that ended on or before this date
   * are billed; later sessions are still open. `null` clears the cutoff.
   */
  billedThrough?: string | null;
  status?: ProjectStatus;
  startDate?: number;
  endDate?: number;
  budget?: number | null;
  createdAt?: number;
  updatedAt?: number;
  /** Set when status becomes completed. `null` on update clears it. */
  completedAt?: number | null;
  archived?: boolean;
  archivedAt?: number;
  tags?: string[];
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  projectId?: string | null;
  urgency: Urgency;
  status: TaskStatus;
  estimateMinutes?: number;
  tags?: string[];
  assignees?: string[];
  dateRange?: string;
  createdAt: number;
  updatedAt?: number;
  completedAt?: number;
  archived?: boolean;
  archivedAt?: number;
  deletedAt?: number;
}

export interface Session {
  id: string;
  taskId: string;
  projectId: string;
  billable: boolean;
  /** First start of the session. Resume does not rewrite it. A finish adjustment can. */
  startedAt: number;
  /**
   * Start of the current running stretch, set on resume. Absent until the
   * session is resumed at least once. Legacy rows (no `timelineVersion`)
   * overwrote `startedAt` instead and never set this.
   */
  resumedAt?: number;
  /**
   * Bounds contract version. `2`+ means `startedAt`/`endedAt` are truthful and
   * the report layer must not reconcile them against `durationSeconds`.
   */
  timelineVersion?: number;
  endedAt?: number;
  durationSeconds: number;
  paused: boolean;
  state: SessionState;
  isDraft?: boolean;
  notes?: SessionNote[];
  frozenAt?: number;
  estimateMinutes?: number;
  /** Estimate value the completion alarm already fired at (local-only latch). */
  completionAckMinutes?: number;
  /** True when finish review was opened from a paused timer. Back returns to paused. */
  finishFromPaused?: boolean;
  /** Client/server edit timestamp (ms) — used to keep local edits over stale remote rows. */
  updatedAt?: number;
  /**
   * Local-only. Set while a write for this row has not been acknowledged.
   * Merge keeps the local copy even when the server clock is ahead of this device.
   * Never sent to the server.
   */
  unacked?: boolean;
  /**
   * Local-only. Note ids deleted here that the server may still hold.
   * A companion close must not put those notes back. Never sent to the server.
   */
  deletedNoteIds?: string[];
  /** How this time was recorded. Absent on rows predating the field. */
  source?: SessionSource;
  /**
   * Inclusive local day this session was invoiced through after its project
   * left the workspace, or when the hours had no project. The project's own
   * `billedThrough` is the cutoff while the project still exists.
   */
  billedThrough?: string | null;
  /**
   * Tags chosen in the companion extension before the draft had a task.
   * Classify copies them onto the task so reports can filter the hours.
   */
  selectedTags?: string[];
  /** Unresolved idle gap awaiting a decision. Rides the sessions JSONB payload. */
  pendingIdleRecovery?: IdleRecovery;
  /**
   * Stretches an AI agent was demonstrably working through.
   * Rides the sessions JSONB payload (same as pendingIdleRecovery) — not a column.
   */
  agentSegments?: AgentSegment[];
}
