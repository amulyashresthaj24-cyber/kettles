/** Store types: the state shape, what persists, and the set/get the slices receive. */

import type { AgentRunStart } from "../agent-runs";
import type { CreateReportShareInput, CreateReportShareResult, ReportShare, UpdateReportShareInput } from "../report/share-types";
import type {
  AwardOutcome,
  CharacterLedgerEntry,
  CharacterProfile,
  CharacterProfileUpdatePatch,
  CustomReward,
  CustomRewardCreateInput,
  CustomRewardUpdatePatch,
  RewardToastPayload,
} from "../rpg/types";
import type { AgentSegment, Client, GoogleCalendarConnection, GoogleCalendarEvent, IdleRecoveryAction, Project, Session, Task, TaskStatus, Urgency, UserPreferences, UserProfile, UserProfilePatch } from "../types";

export type SyncEntity = "clients" | "projects" | "tasks" | "sessions";

export type SyncAction = "create" | "update" | "delete";

export type TaskPatch = Omit<Partial<Task>, "completedAt" | "archivedAt" | "deletedAt"> & {
  completedAt?: number | null;
  archivedAt?: number | null;
  deletedAt?: number | null;
};

export interface State {
  user: { name: string; email?: string } | null;
  clients: Client[];
  projects: Project[];
  tasks: Task[];
  sessions: Session[];
  activeSessionId: string | null;
  selectedProjectId: string | null;
  selectedUrgency: Urgency | "all";
  isLoading: boolean;
  error: string | null;
  lastDailyArchiveDate?: string;
  initialLoadComplete: boolean;
  /**
   * Why the last workspace load failed, or null. Pages gate on
   * `initialLoadComplete`; without this a failed first load left them on
   * skeletons forever with no way to retry.
   */
  initialLoadError: string | null;
  /**
   * Incremental session sync. `sessionsCursor` is the newest server
   * `updatedAt` seen (server clock); `sessionsFullSyncAt` is when the cache was
   * last checked against a complete read (local clock). See fetchRemoteSessions.
   */
  sessionsCursor?: number;
  sessionsFullSyncAt?: number;
  reportShares: ReportShare[];
  reportSharesLoaded: boolean;
  /** True when the last share-list read failed. An empty list is then not "no links". */
  reportSharesLoadFailed: boolean;
  /** `user_profiles` row for the signed-in user. null = not loaded, or none yet. */
  profile: UserProfile | null;
  profileLoaded: boolean;

  // Actions
  setUser: (user: { name: string; email?: string } | null) => void;
  clearError: () => void;
  
  addClient: (c: Omit<Client, "id">) => Promise<Client>;
  updateClient: (id: string, updates: Partial<Omit<Client, "id">>) => Promise<Client>;
  deleteClient: (id: string) => Promise<void>;
  /**
   * Resolve a project form’s client name field into a clientId.
   * Edits the linked client in place; empty name clears. Never opens a picker.
   */
  resolveProjectClientLink: (input: {
    linkedClientId?: string | null;
    clientName: string;
  }) => Promise<string | null>;
  addProject: (p: Omit<Project, "id">) => Promise<Project>;
  updateProject: (id: string, patch: Partial<Omit<Project, "id">>) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  archiveProject: (id: string) => Promise<void>;
  restoreProject: (id: string) => Promise<void>;
  
  addTask: (t: Omit<Task, "id" | "createdAt" | "status"> & { status?: TaskStatus }) => Promise<Task>;
  updateTask: (id: string, patch: Partial<Task>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;
  archiveTask: (id: string) => Promise<void>;
  restoreTask: (id: string) => Promise<void>;
  setTaskStatus: (id: string, status: TaskStatus) => Promise<void>;

  startSession: (taskId: string, billable?: boolean, estimateMinutes?: number) => Promise<Session | null>;
  startDraftSession: (projectId?: string, billable?: boolean, estimateMinutes?: number) => Promise<Session | null>;
  pauseSession: () => Promise<void>;
  /** Auto-pause at the moment input stopped, leaving a gap to resolve. */
  pauseSessionForIdle: (idleSeconds: number) => Promise<void>;
  /** Stamp the return so the gap has a real end. */
  markIdleReturn: (awaySeconds: number) => void;
  /**
   * Apply the user's decision about an idle gap. Idempotent per recovery id.
   * Resolves to a short confirmation of what changed, or `null` when there was
   * nothing left to resolve.
   */
  resolveIdleRecovery: (action: IdleRecoveryAction) => Promise<string | null>;
  /** The session holding an unresolved idle gap, if any. */
  pendingIdleRecoverySessionId: string | null;
  /**
   * Live agent runs (in-memory only — not persisted, not synced).
   * Keyed by runId. Opened by the desktop bridge; closed into a session
   * segment or a draft when the run ends.
   */
  agentRuns: Record<string, AgentSegment>;
  /** Open a live agent segment. Does not start a timer. */
  beginAgentRun: (run: AgentRunStart) => void;
  /**
   * Close a live agent run. With an active session, appends to agentSegments
   * (full array). With no session, may create an unclassified draft. Never
   * auto-starts a timer.
   */
  endAgentRun: (runId: string, status: AgentSegment["status"]) => void;
  resumeSession: () => Promise<void>;
  finishSession: () => Promise<void>;
  resumeFromFinishing: () => Promise<void>;
  confirmSession: (
    adjustedSeconds?: number,
    bounds?: { startedAt: number; endedAt: number }
  ) => Promise<Session | null>;
  saveSessionAsDraft: () => Promise<boolean>;
  reviewDraftSession: (id: string) => Promise<boolean>;
  discardSession: () => Promise<void>;
  /** Delete a banked draft without making it the active session. */
  deleteDraftSession: (id: string) => Promise<void>;
  /** Drop banked drafts older than seven days. */
  pruneExpiredDrafts: () => Promise<void>;
  classifyDraftSession: (taskId: string, projectId: string, billable: boolean) => Promise<boolean>;
  addSessionNote: (text: string) => Promise<boolean>;
  updateSessionNote: (noteId: string, text: string) => Promise<boolean>;
  deleteSessionNote: (noteId: string) => Promise<boolean>;
  stopSession: () => Promise<Session | null>;
  adjustSessionDuration: (id: string, seconds: number) => Promise<void>;
  /** Create a confirmed past time entry without running the timer. */
  addManualSession: (input: {
    taskId?: string;
    taskTitle?: string;
    /** Empty when the hours have no project. */
    projectId?: string | null;
    startedAt: number;
    endedAt: number;
    billable?: boolean;
    description?: string;
  }) => Promise<Session | null>;
  /** Edit an existing confirmed time log. */
  /** Close confirmed sessions that no longer have a project to bill against. */
  markSessionsBilledThrough: (sessionIds: string[], billedThrough: string) => Promise<void>;
  updateManualSession: (
    id: string,
    input: {
      taskId?: string;
      taskTitle?: string;
      /** Empty when the hours have no project. */
      projectId?: string | null;
      startedAt: number;
      endedAt: number;
      billable?: boolean;
      description?: string;
    }
  ) => Promise<Session | null>;

  /** Session id whose completion alarm is currently ringing (transient). */
  completionAlarmSessionId: string | null;
  markCompletionAlarm: (sessionId: string, estimateMinutes: number) => void;
  dismissCompletionAlarm: () => void;
  extendSession: (minutes: number) => Promise<void>;

  setSelectedProject: (id: string | null) => void;
  setSelectedUrgency: (u: Urgency | "all") => void;
  selectedTaskId: string | null;
  setSelectedTaskId: (id: string | null) => void;

  // Data loading
  loadClients: () => Promise<void>;
  loadProjects: () => Promise<void>;
  loadTasks: () => Promise<void>;
  loadSessions: () => Promise<void>;
  loadAll: () => Promise<void>;
  clearAll: () => void;
  performDailyArchive: () => Promise<void>;

  loadReportShares: () => Promise<void>;
  createReportShare: (input: CreateReportShareInput) => Promise<CreateReportShareResult>;
  updateReportShare: (id: string, input: UpdateReportShareInput) => Promise<ReportShare>;
  revokeReportShare: (id: string) => Promise<ReportShare>;
  rotateReportShareToken: (id: string) => Promise<CreateReportShareResult>;
  deleteReportShare: (id: string) => Promise<void>;

  loadProfile: () => Promise<UserProfile | null>;
  saveProfile: (patch: UserProfilePatch) => Promise<UserProfile>;

  preferences?: UserPreferences;
  /** Last local preference edit (ms). Compared against the server clock on load. */
  preferencesUpdatedAt?: number;
  /** Local edits not yet accepted by the server. Retried on next edit or load. */
  preferencesDirty: boolean;
  setPreferences: (patch: Partial<UserPreferences>) => void;
  /** Push pending preferences now, bypassing the debounce. */
  flushPreferences: () => Promise<void>;

  /**
   * Google Calendar overlay. Status is cheap and persisted to avoid a flash of
   * "not connected"; events are view-window caches and stay in memory only.
   */
  googleCalendar?: GoogleCalendarConnection;
  googleCalendarLoaded: boolean;
  googleEvents: GoogleCalendarEvent[];
  /** Window currently covered by `googleEvents` — skip refetch when the view is inside it. */
  googleEventsRange?: { start: number; end: number };
  googleEventsLoading: boolean;
  googleCalendarError?: "reconnect_required" | "failed";

  loadGoogleCalendarStatus: () => Promise<void>;
  loadGoogleEvents: (startMs: number, endMs: number) => Promise<void>;
  /** Returns the OAuth URL; the caller performs the redirect. */
  connectGoogleCalendar: () => Promise<string>;
  completeGoogleCalendarConnect: (code: string, state: string) => Promise<boolean>;
  setGoogleCalendars: (ids: string[]) => Promise<void>;
  disconnectGoogleCalendar: () => Promise<void>;

  /**
   * Optional Game Mode (side mode) state. Never fetched or mutated while
   * `preferences.gameModeEnabled` is false.
   */
  character: CharacterProfile | null;
  characterLedger: CharacterLedgerEntry[];
  customRewards: CustomReward[];
  /** Bounded cache of already-banked idempotency keys to suppress duplicate optimistic awards. */
  characterAwardedKeys: string[];
  characterLoaded: boolean;
  lastRewardEvent: RewardToastPayload | null;

  loadCharacter: () => Promise<CharacterProfile | null>;
  updateCharacterCustomization: (patch: CharacterProfileUpdatePatch) => Promise<CharacterProfile | null>;
  awardTaskCompletion: (task: Task) => Promise<AwardOutcome | null>;
  awardSessionConfirmation: (session: Session, isManual?: boolean) => Promise<AwardOutcome | null>;
  retryCharacterAward: (idempotencyKey: string) => Promise<boolean>;
  purchaseCatalogItem: (itemId: string, autoEquip?: boolean) => Promise<boolean>;
  addCustomReward: (input: CustomRewardCreateInput) => Promise<CustomReward | null>;
  updateCustomReward: (id: string, patch: CustomRewardUpdatePatch) => Promise<CustomReward | null>;
  archiveCustomReward: (id: string) => Promise<void>;
  redeemCustomReward: (id: string) => Promise<boolean>;
  dismissRewardToast: () => void;
}

/** What survives a reload. Everything else is refetched or derived. */
export type PersistedState = Pick<
  State,
  | "sessions"
  | "activeSessionId"
  | "sessionsCursor"
  | "sessionsFullSyncAt"
  | "preferences"
  | "preferencesUpdatedAt"
  | "preferencesDirty"
  | "googleCalendar"
  | "character"
  | "customRewards"
  | "characterAwardedKeys"
  | "characterLedger"
  | "completionAlarmSessionId"
>;

export type RemapSlice = Pick<
  State,
  | "clients"
  | "projects"
  | "tasks"
  | "sessions"
  | "activeSessionId"
  | "pendingIdleRecoverySessionId"
  | "completionAlarmSessionId"
  | "selectedProjectId"
  | "selectedTaskId"
  | "characterAwardedKeys"
  | "characterLedger"
>;

/** `set` as the slices receive it. */
export type SetState = (patch: Partial<State>) => void;

/** `get` as the slices receive it. */
export type GetState = () => State;
