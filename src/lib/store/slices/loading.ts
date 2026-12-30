/** Loading the workspace from the server, daily housekeeping, sign-out reset. */

import { api } from "../../supabase";
import { getSyncEngine } from "../../sync-engine";
import type { Session } from "../../types";
import { ackLocalSessionRepairs, elapsedFor, freezeStaleRunning, isOpenTimer, isRemoteId, normalizeSession, reconcileOpenTimers, reconcileSessionTasks, repairCachedSessions, taskUpdatePayload, withProjectDisplayFallbacks, withTaskDisplayFallbacks } from "../model";
import { cancelPreferencesPush } from "../preferences-push";
import { dropDeletedElsewhere, fetchRemoteSessions, matchOrphanLocalSession, mergeSessionLists, orphanStartCollides, sessionSyncMarks } from "../session-sync";
import { mergeRemoteRows } from "../entity-sync";
import type { GetState, SetState, State } from "../types";
import { adoptServerSessionId, clearSessionAliases, handleSessionApiError, persistSessionPatch, queueMutation, resolveSessionId, serialWrite, settleWrites, writeEntity } from "../writes";
import { clearPendingManualTasks } from "./sessions";
import { DEFAULT_PREFERENCES } from "../defaults";
import { toLocalDateString } from "../../billed";
import { uid } from "../../format";
import { clearSessionNoteDraft, readSessionNoteDraft } from "../../session-note-draft";

function pendingIdleId(sessions: Session[]): string | null {
  return sessions.find((session) => session.pendingIdleRecovery?.status === "pending")?.id ?? null;
}

/**
 * The companion can confirm a timer the app still has open. The unsaved note
 * lives only in the app, so a reload that accepts the remote close has to keep
 * that note or the hours land with nothing the user typed.
 */
function withPendingNoteOnClosedTimer(
  sessions: Session[],
  previousActiveId: string | null,
  pendingNote: string
): { sessions: Session[]; notePatch: { id: string; notes: Session["notes"]; updatedAt: number } | null } {
  if (!pendingNote || !previousActiveId) return { sessions, notePatch: null };
  const closed = sessions.find(
    (session) =>
      session.id === previousActiveId || resolveSessionId(previousActiveId) === session.id
  );
  if (!closed) {
    clearSessionNoteDraft();
    return { sessions, notePatch: null };
  }
  if (isOpenTimer(closed)) return { sessions, notePatch: null };
  if ((closed.notes ?? []).some((note) => note.text === pendingNote)) {
    clearSessionNoteDraft();
    return { sessions, notePatch: null };
  }
  const notes = [
    ...(closed.notes ?? []),
    { id: uid(), timestamp: elapsedFor(normalizeSession(closed)), text: pendingNote },
  ];
  const updatedAt = Date.now();
  return {
    sessions: sessions.map((session) =>
      session.id === closed.id ? { ...session, notes, updatedAt, unacked: true as const } : session
    ),
    notePatch: { id: closed.id, notes, updatedAt },
  };
}

async function persistPendingNoteOnClosedTimer(
  notePatch: { id: string; notes: Session["notes"]; updatedAt: number } | null
) {
  if (!notePatch) return;
  try {
    await persistSessionPatch(notePatch.id, { notes: notePatch.notes, updatedAt: notePatch.updatedAt });
    clearSessionNoteDraft();
  } catch (error) {
    console.warn("Could not save a timer note after the session closed elsewhere:", error);
  }
}

/**
 * A timer is on screen before its create returns. If the tab reloads in that
 * window, the local row comes back from the cache with no queued create.
 * Adopt the server row when the create landed; otherwise queue the create so
 * later pauses are not skipped.
 */
async function recoverOrphanLocalSessions(get: GetState, set: SetState, remoteSessions: Session[]) {
  const engine = getSyncEngine();
  const pendingDeletes = engine.getPendingDeletes("sessions");
  const orphans = get().sessions.filter((session) => {
    if (isRemoteId(session.id) || pendingDeletes.has(session.id)) return false;
    if (engine.hasPending("sessions", session.id) || engine.hasPendingCreate("sessions", session.id)) return false;
    const normalized = normalizeSession(session);
    // Banked drafts, classified timers, and an open unclassified timer all
    // have to reach the server. The companion cannot see a row that stayed
    // on this device, and it would start a second clock beside it.
    return (
      normalized.state === "draft" ||
      !normalized.isDraft ||
      isOpenTimer(normalized)
    );
  });

  for (const local of orphans) {
    const match = matchOrphanLocalSession(local, remoteSessions);
    if (match) {
      adoptServerSessionId(local.id, match, set, get);
      const kept = get().sessions.find((session) => session.id === match.id);
      if (
        kept &&
        (kept.state !== match.state ||
          kept.paused !== match.paused ||
          kept.durationSeconds !== match.durationSeconds ||
          JSON.stringify(kept.notes ?? []) !== JSON.stringify(match.notes ?? []) ||
          kept.unacked)
      ) {
        const { id: _id, unacked: _flag, ...payload } = kept;
        try {
          await persistSessionPatch(match.id, payload);
        } catch (error) {
          console.warn("Could not save a timer recovered after reload:", error);
        }
      }
      continue;
    }
    // A second create would duplicate a row the server already stored.
    // A different task that happened to start in the same millisecond is not that row.
    if (remoteSessions.some((row) => orphanStartCollides(local, row))) continue;
    const { id: _id, unacked: _flag, ...payload } = local;
    queueMutation("sessions", "create", local.id, payload);
  }

  if (orphans.length > 0) {
    try {
      await engine.flush();
    } catch (error) {
      console.warn("Sync flush after recovering a local timer failed:", error);
    }
  }
}

/**
 * A timer left running past the stale cap is paused on this device. Persist
 * that pause so the server and other devices stop counting the forgotten stretch.
 */
/** Persist a cleared draft flag so a classified timer stays classified on the server. */
async function persistClassifiedTimers(before: Session[], after: Session[]) {
  const previous = new Map(before.map((session) => [session.id, session]));
  for (const session of after) {
    const prior = previous.get(session.id);
    if (!prior || prior.isDraft !== true || session.isDraft !== false || !isRemoteId(session.id)) continue;
    try {
      await persistSessionPatch(session.id, { isDraft: false });
    } catch (error) {
      console.warn("Could not clear a stale draft flag on a classified timer:", error);
    }
  }
}

/** Persist a cleared pause stamp so a resumed timer stays running on the server. */
async function persistClearedFrozenAt(before: Session[], after: Session[]) {
  const previous = new Map(before.map((session) => [session.id, session]));
  for (const session of after) {
    const prior = previous.get(session.id);
    if (!prior?.frozenAt || session.frozenAt || session.state !== "running" || !isRemoteId(session.id)) continue;
    try {
      await persistSessionPatch(session.id, { frozenAt: null });
    } catch (error) {
      console.warn("Could not clear a stale pause stamp on a running timer:", error);
    }
  }
}

/** Persist a cleared end time so a reopened timer stays open on the server. */
async function persistReopenedTimers(before: Session[], after: Session[]) {
  const previous = new Map(before.map((session) => [session.id, session]));
  for (const session of after) {
    const prior = previous.get(session.id);
    if (!prior?.endedAt || session.endedAt || !isRemoteId(session.id)) continue;
    try {
      await persistSessionPatch(session.id, { endedAt: null });
    } catch (error) {
      console.warn("Could not reopen a timer the server still marked ended:", error);
    }
  }
}

async function persistFrozenSessions(before: Session[], after: Session[]) {
  const previous = new Map(before.map((session) => [session.id, session]));
  for (const session of after) {
    const prior = previous.get(session.id);
    if (!prior || prior.state !== "running" || session.state !== "paused" || !isRemoteId(session.id)) continue;
    try {
      await persistSessionPatch(session.id, {
        state: "paused",
        paused: true,
        durationSeconds: session.durationSeconds,
        frozenAt: session.frozenAt,
      });
    } catch (error) {
      console.warn("Could not save a timer paused after it ran too long:", error);
    }
  }
}

/** Resend edits that survived a reload before the server acknowledged them. */
async function replayUnackedSessions(get: GetState, set: SetState) {
  const pendingDeletes = getSyncEngine().getPendingDeletes("sessions");
  const unacked = get().sessions.filter(
    (session) => session.unacked && isRemoteId(session.id) && !pendingDeletes.has(session.id)
  );
  for (const session of unacked) {
    const { unacked: _flag, id, ...payload } = session;
    try {
      await persistSessionPatch(
        id,
        session.state === "running" ? { ...payload, frozenAt: null } : payload
      );
    } catch (error) {
      handleSessionApiError(id, error, "Could not resend a session edit", set, get);
    }
  }
}

/** Cold start can ask for the workspace twice: getSession and INITIAL_SESSION. */
let loadAllInFlight: Promise<void> | null = null;
/** A visible-window refresh can overlap the 15s poll. Finish one read before the next. */
let loadSessionsInFlight: Promise<void> | null = null;
let loadSessionsAgain = false;

/** Direct writes are not in the queue. Reading before they land puts the stale server row back. */
async function settleWorkspaceWrites() {
  await Promise.all([
    settleWrites("clients"),
    settleWrites("projects"),
    settleWrites("tasks"),
    settleWrites("sessions"),
  ]);
}

export type LoadingSlice = Pick<
  State,
  | "loadClients"
  | "loadProjects"
  | "loadTasks"
  | "loadSessions"
  | "loadAll"
  | "performDailyArchive"
  | "clearAll"
>;

export const createLoadingSlice = (set: SetState, get: GetState): LoadingSlice => ({
  loadClients: async () => {
    try {
      await settleWrites("clients");
      const { clients } = await api.clients.list();
      set({ clients: mergeRemoteRows("clients", clients || [], get().clients) });
    } catch (error) {
      console.error('Failed to load clients:', error);
    }
  },

  loadProjects: async () => {
    try {
      await settleWrites("projects");
      const { projects } = await api.projects.list();
      set({
        projects: withProjectDisplayFallbacks(
          mergeRemoteRows("projects", projects || [], get().projects)
        ),
      });
    } catch (error) {
      console.error('Failed to load projects:', error);
    }
  },

  loadTasks: async () => {
    try {
      await settleWrites("tasks");
      const { tasks } = await api.tasks.list();
      set({
        tasks: withTaskDisplayFallbacks(mergeRemoteRows("tasks", tasks || [], get().tasks)),
      });
    } catch (error) {
      console.error('Failed to load tasks:', error);
    }
  },

  loadSessions: async () => {
    if (loadSessionsInFlight) {
      loadSessionsAgain = true;
      return loadSessionsInFlight;
    }
    loadSessionsInFlight = (async () => {
      try {
        do {
          loadSessionsAgain = false;
          try {
            // Push queued edits before reading so a restart cannot reload stale rows.
            try {
              await getSyncEngine().flush();
            } catch (error) {
              console.warn("Sync flush before loadSessions failed:", error);
            }
            await settleWorkspaceWrites();

            const remote = await fetchRemoteSessions(get());
            const deletedSessions = getSyncEngine().getPendingDeletes("sessions");
            const remoteSessionsFiltered = remote.sessions.filter((s) => !deletedSessions.has(s.id));
            const previousActiveId = get().activeSessionId;
            const pendingNote = readSessionNoteDraft().trim();
            const merged = dropDeletedElsewhere(
              mergeSessionLists(remoteSessionsFiltered, get().sessions.filter((s) => !deletedSessions.has(s.id))),
              remote,
              previousActiveId
            );
            const repaired = repairCachedSessions(merged);
            const frozenSessions = freezeStaleRunning(repaired);
            const reconciled = reconcileOpenTimers(frozenSessions, previousActiveId);
            const noted = withPendingNoteOnClosedTimer(
              ackLocalSessionRepairs(merged, reconciled.sessions),
              previousActiveId,
              pendingNote
            );
            set({
              sessions: noted.sessions,
              activeSessionId: reconciled.activeSessionId,
              pendingIdleRecoverySessionId: pendingIdleId(noted.sessions),
              ...sessionSyncMarks(remote),
            });
            await persistPendingNoteOnClosedTimer(noted.notePatch);
            await persistReopenedTimers(merged, repaired);
            await persistClearedFrozenAt(merged, repaired);
            await persistClassifiedTimers(merged, repaired);
            await persistFrozenSessions(repaired, reconciled.sessions);
            await recoverOrphanLocalSessions(get, set, remoteSessionsFiltered);
            await replayUnackedSessions(get, set);

            const recovered = reconcileOpenTimers(get().sessions, get().activeSessionId);
            set({
              sessions: ackLocalSessionRepairs(get().sessions, recovered.sessions),
              activeSessionId: recovered.activeSessionId,
              pendingIdleRecoverySessionId: pendingIdleId(recovered.sessions),
            });
            await persistFrozenSessions(reconciled.sessions, recovered.sessions);
            void get().pruneExpiredDrafts();
          } catch (error) {
            console.error('Failed to load sessions:', error);
          }
        } while (loadSessionsAgain);
      } finally {
        loadSessionsInFlight = null;
      }
    })();
    return loadSessionsInFlight;
  },

  loadAll: async () => {
    if (loadAllInFlight) return loadAllInFlight;
    loadAllInFlight = (async () => {
    set({ isLoading: true, error: null, initialLoadError: null });
    try {
      // Flush offline edits first — otherwise loadAll overwrites them with
      // stale server data and time-entry changes look like they "reverted".
      try {
        await getSyncEngine().flush();
      } catch (error) {
        console.warn("Sync flush before loadAll failed:", error);
      }
      await settleWorkspaceWrites();

      // Profile carries preferences, which must reconcile on every sign-in so
      // settings follow the user across devices. Kept off the destructured
      // results because loadProfile handles its own failure and returns null.
      void get().loadProfile();

      const [clientsResult, projectsResult, tasksResult, remoteSessions] = await Promise.all([
        api.clients.list(),
        api.projects.list(),
        api.tasks.list(),
        fetchRemoteSessions(get()),
      ]);

      const syncEngine = getSyncEngine();
      const deletedSessions = syncEngine.getPendingDeletes("sessions");

      const remoteSessionsFiltered = remoteSessions.sessions.filter((s) => !deletedSessions.has(s.id));
      const previousActiveId = get().activeSessionId;
      const pendingNote = readSessionNoteDraft().trim();

      const mergedSessions = dropDeletedElsewhere(
        mergeSessionLists(remoteSessionsFiltered, get().sessions.filter((s) => !deletedSessions.has(s.id))),
        remoteSessions,
        previousActiveId
      );
      const repairedSessions = repairCachedSessions(mergedSessions);
      const frozenSessions = freezeStaleRunning(repairedSessions);
      const reconciled = reconcileOpenTimers(frozenSessions, previousActiveId);
      const noted = withPendingNoteOnClosedTimer(
        ackLocalSessionRepairs(mergedSessions, reconciled.sessions),
        previousActiveId,
        pendingNote
      );
      const sessions = noted.sessions;

      const tasks = reconcileSessionTasks(
        withTaskDisplayFallbacks(mergeRemoteRows("tasks", tasksResult.tasks || [], get().tasks)),
        sessions,
        (taskId) => !isRemoteId(taskId) || syncEngine.hasPendingCreate("tasks", taskId)
      );

      const remoteProjectsFiltered = withProjectDisplayFallbacks(
        mergeRemoteRows("projects", projectsResult.projects || [], get().projects)
      );

      const remoteClientsFiltered = mergeRemoteRows(
        "clients",
        clientsResult.clients || [],
        get().clients
      );

      set({
        clients: remoteClientsFiltered,
        projects: remoteProjectsFiltered,
        tasks,
        sessions,
        activeSessionId: reconciled.activeSessionId,
        pendingIdleRecoverySessionId: pendingIdleId(sessions),
        initialLoadComplete: true,
        initialLoadError: null,
        ...sessionSyncMarks(remoteSessions),
      });
      await persistPendingNoteOnClosedTimer(noted.notePatch);
      await persistReopenedTimers(mergedSessions, repairedSessions);
      await persistClearedFrozenAt(mergedSessions, repairedSessions);
      await persistClassifiedTimers(mergedSessions, repairedSessions);
      await persistFrozenSessions(repairedSessions, sessions);
      await recoverOrphanLocalSessions(get, set, remoteSessionsFiltered);
      await replayUnackedSessions(get, set);
      const recovered = reconcileOpenTimers(get().sessions, get().activeSessionId);
      set({
        sessions: ackLocalSessionRepairs(get().sessions, recovered.sessions),
        activeSessionId: recovered.activeSessionId,
        pendingIdleRecoverySessionId: pendingIdleId(recovered.sessions),
      });
      await persistFrozenSessions(sessions, recovered.sessions);

      // Housekeeping. It used to hold the loading state open while it wrote
      // every archived row, one request each.
      void get().performDailyArchive();
      void get().pruneExpiredDrafts();

      if (get().preferences?.gameModeEnabled) {
        void get().loadCharacter();
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";
      set({ error: message, initialLoadError: message });
    } finally {
      set({ isLoading: false });
    }
    })();
    try {
      await loadAllInFlight;
    } finally {
      loadAllInFlight = null;
    }
  },

  performDailyArchive: async () => {
    // Local calendar day, not UTC: a Nepal morning is still "yesterday" in ISO.
    const today = toLocalDateString(new Date());
    const lastArchiveDate = get().lastDailyArchiveDate;

    if (lastArchiveDate === today) {
      return;
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayStartMs = todayStart.getTime();
    const tasksToArchive = get().tasks.filter((t) => {
      if (t.status !== "done" || t.archived) return false;
      // Older completed tasks never stored completedAt. Fall back to the last
      // edit so they still leave the active list the next day.
      const completedAt = t.completedAt ?? t.updatedAt ?? t.createdAt;
      return !!completedAt && completedAt < todayStartMs;
    });

    const projectsToArchive = get().projects.filter((p) => {
      if (p.status !== "completed" || p.archived || p.archivedAt) return false;
      // Older completed projects never stored completedAt. Fall back to the
      // last edit so they still leave the active list the next day.
      const completedAt = p.completedAt ?? p.updatedAt ?? p.createdAt;
      return !!completedAt && completedAt < todayStartMs;
    });

    if (tasksToArchive.length === 0 && projectsToArchive.length === 0) {
      set({ lastDailyArchiveDate: today });
      return;
    }

    const now = Date.now();
    const taskIds = new Set(tasksToArchive.map((t) => t.id));
    const projectIds = new Set(projectsToArchive.map((p) => p.id));
    const previousTasks = get().tasks;
    const previousProjects = get().projects;
    // Archive on screen first; the writes follow, each in its entity's lane.
    set({
      tasks: get().tasks.map((t) => (taskIds.has(t.id) ? { ...t, archived: true, archivedAt: now } : t)),
      projects: get().projects.map((p) =>
        projectIds.has(p.id) ? { ...p, archived: true, archivedAt: now, status: "archived" } : p
      ),
    });

    const failedTaskIds = new Set<string>();
    const failedProjectIds = new Set<string>();
    await Promise.all([
      ...tasksToArchive.map((task) =>
        serialWrite("tasks", () =>
          writeEntity("tasks", "update", task.id, taskUpdatePayload(task, { archived: true, archivedAt: now }))
        ).catch((error) => {
          failedTaskIds.add(task.id);
          console.error(`Failed to archive task ${task.id}:`, error);
        })
      ),
      ...projectsToArchive.map((project) =>
        serialWrite("projects", () =>
          writeEntity("projects", "update", project.id, { archived: true, archivedAt: now, status: "archived" })
        ).catch((error) => {
          failedProjectIds.add(project.id);
          console.error(`Failed to archive project ${project.id}:`, error);
        })
      ),
    ]);

    if (failedTaskIds.size > 0 || failedProjectIds.size > 0) {
      set({
        tasks: get().tasks.map((t) => {
          if (!failedTaskIds.has(t.id)) return t;
          return previousTasks.find((row) => row.id === t.id) ?? t;
        }),
        projects: get().projects.map((p) => {
          if (!failedProjectIds.has(p.id)) return p;
          return previousProjects.find((row) => row.id === p.id) ?? p;
        }),
        error: "Could not archive finished work. It will try again on the next load.",
      });
      return;
    }

    set({ lastDailyArchiveDate: today });
  },

  clearAll: () => {
    // A debounced push firing after sign-out would write under whatever token
    // is current by then. AuthProvider.signOut flushes before signing out.
    cancelPreferencesPush();
    clearSessionAliases();
    clearPendingManualTasks();
    // The note draft is module state, not part of the store. Leaving it would
    // prefill the next account's timer on this same tab.
    clearSessionNoteDraft();
    set({
      clients: [],
      projects: [],
      tasks: [],
      sessions: [],
      activeSessionId: null,
      pendingIdleRecoverySessionId: null,
      agentRuns: {},
      completionAlarmSessionId: null,
      selectedProjectId: null,
      selectedTaskId: null,
      user: null,
      error: null,
      lastDailyArchiveDate: undefined,
      initialLoadComplete: false,
      initialLoadError: null,
      // The next account starts from a full read of its own sessions.
      sessionsCursor: undefined,
      sessionsFullSyncAt: undefined,
      reportShares: [],
      reportSharesLoaded: false,
      reportSharesLoadFailed: false,
      profile: null,
      profileLoaded: false,
      // Preferences are per account. Keeping them let the next account on this
      // device inherit them, app-usage tracking consent included, and a dirty
      // flag pushed them into that account's profile. Sign-in reloads them.
      preferences: { ...DEFAULT_PREFERENCES },
      preferencesUpdatedAt: undefined,
      preferencesDirty: false,
      googleCalendar: undefined,
      googleCalendarLoaded: false,
      googleEvents: [],
      googleEventsRange: undefined,
      googleEventsLoading: false,
      googleCalendarError: undefined,
      character: null,
      characterLedger: [],
      customRewards: [],
      characterAwardedKeys: [],
      characterLoaded: false,
      lastRewardEvent: null,
    });
  },
});
