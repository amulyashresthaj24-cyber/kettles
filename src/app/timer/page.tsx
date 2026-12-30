"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  Play,
  Pause,
  Plus,
  CaretDown,
  PencilSimple,
  X,
  Trash,
  CheckCircle,
  MagnifyingGlass,
  Timer,
  BellRinging,
} from "@/components/ui/icon";
import { isOverlayOpen } from "@/lib/key-events";
import { isClosingSession, useApp } from "@/lib/store-supabase";
import { cn } from "@/lib/utils";
import { panelClass, ui } from "@/components/ui/system";
import { Field, Panel } from "@/components/ui/panel";
import { Badge } from "@/components/ui/badge";
import { AnalogSpot } from "@/components/AnalogSpot";
import { EmptyState } from "@/components/ui/empty-state";
import { SkeletonRows } from "@/components/ui/skeleton";
import { WorkspaceLoading } from "@/components/WorkspaceLoading";
import { PageLayout, PageHeader } from "@/components/layout";
import { useAnalog } from "@/lib/use-analog";
import { formatDuration, formatHMS, formatMinSec, formatMSS, formatWallTime, noteElapsedSeconds } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { ProjectMark, ProjectOptionLabel } from "@/components/ProjectMark";
import { useNotification } from "@/components/ui/notification";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { UrgencyDot } from "@/components/UrgencyDot";
import { Switch } from "@/components/settings/grouped";
import { AddTaskModal } from "@/components/AddTaskModal";
import { AddProjectModal } from "@/components/AddProjectModal";
import { TaskFinishedState } from "@/components/TaskFinishedState";
import { SessionAiNotes } from "@/components/SessionAiNotes";
import type { Project, Session, Task } from "@/lib/types";
import { describeSessionSites } from "@/lib/browser-activity";
import { localDayBounds } from "@/lib/local-day";
import { adjustedLogSeconds, boundsFromClockTimes, durationBetweenClockTimes, finishWindowLabel, workedSecondsBetweenClockTimes } from "@/lib/timer-adjust";
import { noteInputAfterFinish, readSessionNoteDraft, writeSessionNoteDraft } from "@/lib/session-note-draft";
import { getAppUsageSummary, isDesktop } from "@/lib/desktop";
import { elapsedSecondsFor } from "@/lib/session-timeline";
import { isExpiredDraft } from "@/lib/draft-sessions";
import { billableForProject, isProjectArchived, projectsForNewWork } from "@/lib/projects-list";
import { isOpenTimer, normalizeSession } from "@/lib/store/model";
import { canLogClassifiedTimer, classifiedTimerTaskTitle } from "@/lib/timer-finish";
import { SessionBrowserSites } from "@/components/SessionBrowserSites";
import { useNow } from "@/lib/use-now";
import { indexById } from "@/lib/collections";
import { Modal } from "@/components/ui/modal";
import { AnchoredOverlay } from "@/components/ui/anchored-overlay";

/** Loaded only in Analog: it brings the live kettle. */
const AnalogTimer = dynamic(() => import("@/components/lcd/AnalogTimer").then((mod) => mod.AnalogTimer), {
  ssr: false,
  loading: () => <div className="lcd-timer" />,
});
const AnalogSetup = dynamic(() => import("@/components/lcd/AnalogTimer").then((mod) => mod.AnalogSetup), { ssr: false });

const URGENCY_ORDER = { urgent: 0, high: 1, normal: 2, low: 3 } as const;
/** Running time after which the page asks whether the user is still working. */
const IDLE_WARNING_SECONDS = 3600;
const FOCUS_RING_SIZE = 320;
const FOCUS_RING_R = 150;
const FOCUS_RING_CIRC = 2 * Math.PI * FOCUS_RING_R;

function toTimeInput(ms: number) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}


function elapsedForSession(session: Session) {
  return elapsedSecondsFor(session);
}

function dayBoundsFor(timestamp: number) {
  return localDayBounds(timestamp);
}

function sessionReferenceTime(session: Session) {
  return session.endedAt ?? session.frozenAt ?? session.startedAt;
}

function projectProgressLabel(projectId: string | null | undefined, allTasks: Task[]) {
  if (!projectId) return undefined;
  const projectTasks = allTasks.filter((task) => task.projectId === projectId && !task.archived && !task.deletedAt);
  if (projectTasks.length === 0) return undefined;
  const done = projectTasks.filter((task) => task.status === "done").length;
  return `${done} of ${projectTasks.length} tasks complete`;
}

function buildSessionReflection({
  logged,
  sessions,
  task,
  project,
  notesCount,
  includeCleanDraftReflection = false,
}: {
  logged: Session;
  sessions: Session[];
  task?: Task;
  project?: Project;
  notesCount: number;
  includeCleanDraftReflection?: boolean;
}) {
  const { start, end } = dayBoundsFor(logged.endedAt ?? Date.now());
  const todaySessions = sessions.filter((item) => {
    const ref = sessionReferenceTime(item);
    return ref >= start && ref < end;
  });
  const todayDrafts = todaySessions.filter((item) => normalizeSession(item).state === "draft");
  if (includeCleanDraftReflection && todayDrafts.length === 0) return "No drafts left today.";

  if (notesCount > 0) {
    return `You captured ${notesCount} note${notesCount === 1 ? "" : "s"} for your report.`;
  }

  const confirmedToday = todaySessions.filter((item) => normalizeSession(item).state === "confirmed");
  const longestToday = Math.max(...confirmedToday.map((item) => item.durationSeconds), 0);
  if (logged.durationSeconds >= longestToday && confirmedToday.length > 1) {
    return "This was your longest session today.";
  }

  if (project) {
    const projectSeconds = sessions
      .filter((item) => item.projectId === project.id && normalizeSession(item).state === "confirmed")
      .reduce((total, item) => total + item.durationSeconds, 0);
    if (projectSeconds >= 10 * 3600 && projectSeconds - logged.durationSeconds < 10 * 3600) {
      return `${project.name} crossed 10 logged hours.`;
    }
  }

  if (task) {
    const taskSessions = sessions.filter((item) => item.taskId === task.id && normalizeSession(item).state === "confirmed");
    if (taskSessions.length > 1) {
      return `This task was completed after ${taskSessions.length} sessions.`;
    }
  }

  return undefined;
}

export default function TimerPage() {
  const analog = useAnalog();
  const router = useRouter();
  const tasks = useApp((s) => s.tasks);
  const projects = useApp((s) => s.projects);
  const clients = useApp((s) => s.clients);
  const sessions = useApp((s) => s.sessions);
  const preferences = useApp((s) => s.preferences);
  const initialLoadComplete = useApp((s) => s.initialLoadComplete);
  const activeSessionId = useApp((s) => s.activeSessionId);
  const session = useApp((s) =>
    activeSessionId ? s.sessions.find((x) => x.id === activeSessionId) : undefined
  );

  const { notify } = useNotification();
  const startSession = useApp((s) => s.startSession);
  const startDraftSession = useApp((s) => s.startDraftSession);
  const pauseSession = useApp((s) => s.pauseSession);
  const resumeSession = useApp((s) => s.resumeSession);
  const finishSession = useApp((s) => s.finishSession);
  const resumeFromFinishing = useApp((s) => s.resumeFromFinishing);
  const confirmSession = useApp((s) => s.confirmSession);
  const saveSessionAsDraft = useApp((s) => s.saveSessionAsDraft);
  const discardSession = useApp((s) => s.discardSession);
  const classifyDraftSession = useApp((s) => s.classifyDraftSession);
  const addSessionNote = useApp((s) => s.addSessionNote);
  const updateSessionNote = useApp((s) => s.updateSessionNote);
  const deleteSessionNote = useApp((s) => s.deleteSessionNote);
  const addTask = useApp((s) => s.addTask);
  const updateTask = useApp((s) => s.updateTask);
  const setTaskStatus = useApp((s) => s.setTaskStatus);
  const completionAlarmSessionId = useApp((s) => s.completionAlarmSessionId);
  const dismissCompletionAlarm = useApp((s) => s.dismissCompletionAlarm);
  const extendSession = useApp((s) => s.extendSession);

  const [taskId, setTaskId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [billable, setBillable] = useState(false);
  const [estimateMin, setEstimateMin] = useState("");
  const [taskQuery, setTaskQuery] = useState("");
  const [draftSetup, setDraftSetup] = useState(false);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showQuickNote, setShowQuickNote] = useState(false);
  const [noteInput, setNoteInput] = useState("");
  const [noteWarning, setNoteWarning] = useState("");
  const [adjustEditing, setAdjustEditing] = useState(false);
  const [adjustStart, setAdjustStart] = useState("");
  const [adjustEnd, setAdjustEnd] = useState("");
  const [adjustDuration, setAdjustDuration] = useState("");
  const [idleVisible, setIdleVisible] = useState(false);
  const [savedDraft, setSavedDraft] = useState(false);
  const [loggedSession, setLoggedSession] = useState<{
    seconds: number;
    taskId?: string;
    taskTitle: string;
    projectName?: string;
    clientName?: string;
    totalLoggedSeconds: number;
    notesCount: number;
    sessionCount: number;
    projectProgressLabel?: string;
    reflection?: string;
    isCompleted?: boolean;
  } | null>(null);
  const [draftTaskTitle, setDraftTaskTitle] = useState("");
  const [draftProjectId, setDraftProjectId] = useState("");
  const [draftBillable, setDraftBillable] = useState<boolean | null>(null);
  const [draftErrors, setDraftErrors] = useState<string[]>([]);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const audioReady = useRef(false);
  const finishReturnPaused = useRef(false);
  const setupRef = useRef<HTMLDivElement>(null);
  const railNoteRef = useRef<HTMLTextAreaElement>(null);
  const idleWarningShown = useRef(false);
  const processedFinishParam = useRef(false);
  const lastSyncedTaskRef = useRef<string | null>(null);
  const siteSummaryGen = useRef(0);

  const activeTask = session ? tasks.find((t) => t.id === session.taskId) : tasks.find((t) => t.id === taskId);
  const activeProject = session ? projects.find((p) => p.id === session.projectId) : projects.find((p) => p.id === projectId);
  const activeClient = activeProject?.clientId ? clients.find((c) => c.id === activeProject.clientId) : undefined;
  const sessionId = session?.id;
  const sessionStartedAt = session?.startedAt;

  // Prefill planned time only from task estimate or an explicit settings default (>0).
  // Never force 25m — empty means count-up from zero.
  useEffect(() => {
    const defaultMin = preferences?.defaultFocusDuration ?? 0;
    if (!taskId) {
      setEstimateMin(defaultMin > 0 ? String(defaultMin) : "");
      return;
    }
    const t = tasks.find((x) => x.id === taskId);
    if (t?.estimateMinutes && t.estimateMinutes > 0) {
      setEstimateMin(String(t.estimateMinutes));
    } else if (defaultMin > 0) {
      setEstimateMin(String(defaultMin));
    } else {
      setEstimateMin("");
    }
  }, [taskId, tasks, preferences?.defaultFocusDuration]);

  // Project follows the selected task: a task with a project fills it; a task
  // without a project clears it. Only fires when the task itself changes, so a
  // manual project override on a project-less task is preserved.
  useEffect(() => {
    if (!taskId) {
      lastSyncedTaskRef.current = null;
      return;
    }
    if (lastSyncedTaskRef.current === taskId) return;
    lastSyncedTaskRef.current = taskId;
    const t = tasks.find((x) => x.id === taskId);
    setProjectId(t?.projectId ?? "");
  }, [taskId, tasks]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!window.location.search.includes("finish=1")) {
      // A later Finish link on this same page visit has to be able to run.
      processedFinishParam.current = false;
      return;
    }
    if (processedFinishParam.current) return;
    if (!session) {
      // A leftover finish=1 used to sit in the URL and finish the next timer
      // started on this page. Wait for the workspace so a rehydrating clock
      // still opens review.
      if (!initialLoadComplete) return;
      const url = new URL(window.location.href);
      url.searchParams.delete("finish");
      window.history.replaceState({}, "", url.pathname + url.search);
      // replaceState does not re-render, so the latch has to clear here or a
      // later Finish link on this same page is ignored.
      processedFinishParam.current = false;
      return;
    }
    if (session.state === "finishing") {
      // Finish already opened review. Leaving finish=1 in the URL used to
      // finish the timer again as soon as Continue put it back to running.
      const url = new URL(window.location.href);
      url.searchParams.delete("finish");
      window.history.replaceState({}, "", url.pathname + url.search);
      processedFinishParam.current = false;
      return;
    }
    // Idle recovery owns the timer until the gap is answered. Keep finish=1
    // so resolving the gap still opens the review the user asked for.
    if (session.pendingIdleRecovery?.status === "pending") return;
    // The Finish button already refuses to close over an unsaved note. A
    // Finish link used to skip that check and drop the typed text.
    if (noteInput.trim()) {
      warnUnsavedNote();
      return;
    }
    processedFinishParam.current = true;
    void finishSession().then(() => {
      // A refused finish used to put finish=1 back in play and retry forever.
      // Idle recovery still keeps the flag, because that path returns above.
      const url = new URL(window.location.href);
      url.searchParams.delete("finish");
      window.history.replaceState({}, "", url.pathname + url.search);
      processedFinishParam.current = false;
    });
  });

  // This page no longer re-renders every second: the live clock lives in
  // FocusRing and LiveDuration. `elapsed` here is as of the last render, which
  // is exact for paused and finishing sessions (their clock is frozen). Handlers
  // read `liveElapsed()` so a running session is measured at the click.
  const elapsed = session ? elapsedForSession(session) : 0;
  const liveElapsed = () => (session ? elapsedForSession(session) : 0);
  // Active sessions use the persisted session estimate (survives reloads and
  // draft sessions); the picker's local input only matters pre-start.
  const estimateSec = session
    ? (session.estimateMinutes ?? activeTask?.estimateMinutes ?? 0) * 60
    : Number(estimateMin || activeTask?.estimateMinutes || 0) * 60;
  const isFinishing = session?.state === "finishing";
  const seededDraftReview = useRef<string | null>(null);
  const isPaused = session?.state === "paused";
  const idlePending = !!session && session.pendingIdleRecovery?.status === "pending";
  // A deleted task clears `taskId` on a session that was already classified.
  // Those hours stay a normal log; only an unclassified draft has no task yet.
  const isDraft = !!session && (session.isDraft === true || session.state === "draft");
  // Finish review used to start with no project and no billing choice, so
  // logging a draft could drop the project already stored on that timer.
  useEffect(() => {
    if (!session || !isFinishing || !isDraft) {
      if (!isFinishing) seededDraftReview.current = null;
      return;
    }
    if (seededDraftReview.current === session.id) return;
    seededDraftReview.current = session.id;
    setDraftProjectId(session.projectId || "");
    setDraftBillable(typeof session.billable === "boolean" ? session.billable : null);
  }, [session, isFinishing, isDraft]);
  const noteCount = session?.notes?.length ?? 0;
  const draftSessions = useMemo(
    () => sessions.filter((item) => normalizeSession(item).state === "draft" && !isExpiredDraft(item, Date.now())),
    [sessions]
  );
  const openTaskCount = useMemo(
    () => tasks.filter((t) => t.status !== "done" && !t.archived && !t.deletedAt).length,
    [tasks]
  );
  // Same rule as the dashboard's "Today Tracked": confirmed entries that ended today.
  const today = dayBoundsFor(Date.now());
  const todaySeconds = useMemo(
    () =>
      sessions
        .filter((item) => item.endedAt && normalizeSession(item).state === "confirmed" && item.endedAt >= today.start && item.endedAt < today.end)
        .reduce((sum, item) => sum + item.durationSeconds, 0),
    [sessions, today.start, today.end]
  );
  const loggedOnTask = useMemo(
    () =>
      session?.taskId
        ? sessions.filter((item) => item.taskId === session.taskId && normalizeSession(item).state === "confirmed")
        : [],
    [sessions, session?.taskId]
  );
  const loggedOnTaskSeconds = loggedOnTask.reduce((sum, item) => sum + item.durationSeconds, 0);

  /** Wide screens keep the note box in the side rail. False when it is hidden. */
  const focusRailNote = () => {
    const field = railNoteRef.current;
    if (!field || field.offsetParent === null) return false;
    field.focus();
    return true;
  };

  // Completion detection, auto-pause, and alarm audio are owned globally by
  // DesktopShell — this page only renders the AlarmModal surface.

  // "Still working?" after an hour of running. Scheduled for the moment the
  // hour is up rather than checked on every tick.
  const noteStartedAt = useRef<number | null>(null);
  useEffect(() => {
    const startedAt = session?.startedAt ?? null;
    // The server replaces the local session id while the clock is already
    // running. Resetting on that id change wiped a note typed during the start.
    if (noteStartedAt.current === startedAt) return;
    const previousStartedAt = noteStartedAt.current;
    noteStartedAt.current = startedAt;
    idleWarningShown.current = false;
    setIdleVisible(false);
    setNoteWarning("");
    setShowQuickNote(false);
    if (previousStartedAt === null && startedAt !== null) {
      setNoteInput(readSessionNoteDraft());
      return;
    }
    setNoteInput("");
    writeSessionNoteDraft("");
  }, [session?.startedAt]);

  // The pet can finish this timer while the page stays mounted. Finish saves
  // the typed note; leaving it in the field would log the same note again.
  useEffect(() => {
    const next = noteInputAfterFinish(
      noteInput,
      readSessionNoteDraft(),
      session?.state === "finishing"
    );
    if (next === noteInput) return;
    setNoteInput(next);
    setNoteWarning("");
  }, [session?.state, noteInput]);

  useEffect(() => {
    if (!session || session.state !== "running" || idleWarningShown.current) return;
    const msLeft = (IDLE_WARNING_SECONDS - elapsedForSession(session) + 1) * 1000;
    const id = window.setTimeout(() => {
      idleWarningShown.current = true;
      setIdleVisible(true);
    }, Math.max(0, msLeft));
    return () => window.clearTimeout(id);
  }, [session]);

  useEffect(() => {
    setConfirmDiscard(false);
  }, [session?.id, session?.state]);

  useEffect(() => {
    if (!draftSetup) return;
    setupRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [draftSetup]);

  // Keep the shortcut body in a ref so the listener registers once. Inlining it
  // in the effect with no dep array re-bound window on every render — and every
  // elapsed-second tick is a render.
  const shortcutHandler = useRef<(e: KeyboardEvent) => void>(() => {});
  shortcutHandler.current = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
    // Space on a dialog button pressed the button and paused the timer.
    if (isOverlayOpen()) return;
    if (!session) {
      if (e.key === "Escape") clearSelection();
      if (e.key !== "Enter") return;
      // Enter on a control outside the picker (New task, a dialog button)
      // belongs to that control.
      const control = e.target instanceof Element ? e.target.closest("button, a") : null;
      if (control && !control.closest("[data-focus-picker]")) return;
      const selected = tasks.find((task) => task.id === taskId);
      if (!selected && !draftSetup) return;
      // Otherwise the focused button is clicked as well and starts it twice.
      e.preventDefault();
      if (selected) void handleQuickStart(selected);
      else void handleStartDraft();
      return;
    }
    if (session.state === "finishing") return;
    const idlePending = session.pendingIdleRecovery?.status === "pending";
    if (e.key === " ") {
      e.preventDefault();
      if (session.state === "running") pauseSession();
      else if (!idlePending) resumeSession();
    }
    if (e.key.toLowerCase() === "f" && !idlePending && (session.state === "running" || session.state === "paused")) handleFinish();
    if (e.key.toLowerCase() === "n" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (!focusRailNote()) setShowQuickNote(true);
    }
    if (e.key === "Escape") {
      setShowNotes(false);
      setShowQuickNote(false);
    }
  };

  useEffect(() => {
    const handler = (e: KeyboardEvent) => shortcutHandler.current(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const projectById = useMemo(() => indexById(projects), [projects]);

  const openTasks = useMemo(() => {
    const query = taskQuery.trim().toLowerCase();
    return tasks
      .filter((t) => t.status !== "done" && !t.archived && !t.deletedAt)
      .filter((t) => {
        const project = t.projectId ? projectById.get(t.projectId) : undefined;
        return !project || !isProjectArchived(project);
      })
      .filter((t) => {
        if (!query) return true;
        const projectName = (t.projectId ? projectById.get(t.projectId)?.name : undefined) ?? "";
        return t.title.toLowerCase().includes(query) || projectName.toLowerCase().includes(query);
      })
      .sort((a, b) => {
        const doing = Number(b.status === "doing") - Number(a.status === "doing");
        if (doing !== 0) return doing;
        return URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency];
      });
  }, [tasks, projectById, taskQuery]);

  // start*Session resolve to null on failure. Clicking "Start Focus" on a
  // network blip used to do nothing at all, with no explanation.
  const warnStartFailed = () => {
    const state = useApp.getState();
    if (isClosingSession()) {
      notify({
        title: "The last timer is still saving",
        description: "Wait until it finishes, then start another.",
        tone: "error",
      });
      return;
    }
    if (state.activeSessionId || state.sessions.some(isOpenTimer)) {
      notify({
        title: "A timer is already open",
        description: "Finish or discard it before starting another.",
        tone: "error",
      });
      return;
    }
    if (state.error) {
      notify({
        title: "Couldn't start the timer",
        description: state.error,
        tone: "error",
      });
      state.clearError();
      return;
    }
    notify({
      title: "Couldn't start the timer",
      description: "Nothing was recorded. Check your connection and try again.",
      tone: "error",
    });
  };

  const handleStartDraft = async () => {
    audioReady.current = true;
    if (!useApp.getState().initialLoadComplete) await useApp.getState().loadAll();
    const est = Number(estimateMin) > 0 ? Number(estimateMin) : undefined;
    if (!(await startDraftSession(projectId, billable, est))) warnStartFailed();
  };

  const handleSelectTask = (t: Task) => {
    setDraftSetup(false);
    setTaskId(t.id);
    setProjectId(t.projectId ?? "");
    setBillable(billableForProject(projects, t.projectId));
    if (t.estimateMinutes) setEstimateMin(String(t.estimateMinutes));
  };

  const clearSelection = () => {
    setTaskId("");
    setProjectId("");
    setBillable(false);
    setDraftSetup(false);
    setTaskQuery("");
  };

  const handleQuickStart = async (t: Task) => {
    if (!useApp.getState().initialLoadComplete) await useApp.getState().loadAll();
    const alreadySelected = taskId === t.id;
    handleSelectTask(t);
    audioReady.current = true;
    const chosen = alreadySelected
      ? (Number(estimateMin) > 0 ? Number(estimateMin) : 0)
      : t.estimateMinutes;
    // loadAll can fill projects after this click. Read them again so a billable
    // project is not started as internal just because the list was still empty.
    const startBillable = alreadySelected
      ? billable
      : billableForProject(useApp.getState().projects, t.projectId);
    if (!(await startSession(t.id, startBillable, chosen))) warnStartFailed();
  };

  const submitNote = async () => {
    const text = noteInput;
    if (!text.trim()) return false;
    const saved = await addSessionNote(text);
    if (!saved) return false;
    setNoteInput("");
    writeSessionNoteDraft("");
    setNoteWarning("");
    setShowQuickNote(false);
    return true;
  };

  const warnUnsavedNote = () => {
    if (!noteInput.trim()) return false;
    setNoteWarning("You have an unsaved note. Save it or it will be discarded.");
    if (!focusRailNote()) setShowNotes(true);
    return true;
  };

  const handleFinish = () => {
    if (session?.pendingIdleRecovery?.status === "pending") return;
    if (warnUnsavedNote()) return;
    finishReturnPaused.current = session?.state === "paused";
    finishSession();
  };

  const handleBackToTimer = async () => {
    setSavedDraft(false);
    setAdjustEditing(false);
    const returnPaused = finishReturnPaused.current || session?.finishFromPaused === true;
    await resumeFromFinishing();
    if (returnPaused) await pauseSession();
  };

  const handleDiscardActive = async (e?: React.MouseEvent) => {
    e?.preventDefault();
    e?.stopPropagation();
    await discardSession();
    setTaskId("");
    setProjectId("");
    setBillable(false);
    setEstimateMin("");
    setDraftSetup(false);
    setTaskQuery("");
    router.push("/timer");
  };

  /**
   * Bank the active session and show the summary.
   *
   * confirmSession closes the timer on screen before its write goes out, so
   * the summary is built from that local entry straight away. Waiting for the
   * server first left the picker screen flashing up for a whole round trip.
   * If the server refuses, the store reopens the timer and reports why; the
   * summary is taken down again.
   */
  const bankAndSummarize = async ({
    seconds,
    bounds,
    task,
    project,
    client,
    completed,
    celebrate,
    includeCleanDraftReflection = false,
  }: {
    seconds: number;
    bounds?: { startedAt: number; endedAt: number };
    task?: Task;
    project?: Project;
    client?: { name: string };
    completed: boolean;
    celebrate: boolean;
    includeCleanDraftReflection?: boolean;
  }) => {
    const notesCountSnapshot = session?.notes?.length ?? 0;
    const sessionIdAtConfirm = session?.id;
    const confirming = confirmSession(seconds, bounds);
    const siteGen = ++siteSummaryGen.current;
    const wantSites =
      celebrate &&
      isDesktop() &&
      preferences?.appUsageTrackingEnabled === true &&
      preferences?.browserSiteTrackingEnabled === true &&
      !!session &&
      !!sessionIdAtConfirm;

    if (!celebrate) {
      router.push("/timer");
    }

    const logged = await confirming;
    if (!logged) {
      siteSummaryGen.current += 1;
      setLoggedSession(null);
      return false;
    }
    // Mark the task done only after the hours are banked. A refused status
    // write must not leave the summary saying the task is completed.
    let markedDone = false;
    if (completed && task) {
      try {
        await setTaskStatus(task.id, "done");
        markedDone = useApp.getState().tasks.some((item) => item.id === task.id && item.status === "done");
      } catch {
        markedDone = false;
      }
    }
    if (celebrate) {
      const state = useApp.getState();
      const taskSessions = task
        ? state.sessions.filter(
            (item) => item.taskId === task.id && normalizeSession(item).state === "confirmed"
          )
        : [logged];
      setLoggedSession({
        seconds: logged.durationSeconds,
        taskId: task?.id,
        taskTitle: classifiedTimerTaskTitle(task),
        projectName: project?.name,
        clientName: client?.name,
        totalLoggedSeconds: taskSessions.reduce((total, item) => total + item.durationSeconds, 0),
        notesCount: notesCountSnapshot,
        sessionCount: taskSessions.length,
        projectProgressLabel: task ? projectProgressLabel(task.projectId, state.tasks) : undefined,
        reflection: buildSessionReflection({
          logged,
          sessions: state.sessions,
          task,
          project,
          notesCount: notesCountSnapshot,
          includeCleanDraftReflection,
        }),
        isCompleted: markedDone,
      });
      if (wantSites && session) {
        const startedAt = session.startedAt;
        void getAppUsageSummary(startedAt, Date.now()).then((spans) => {
          if (siteSummaryGen.current !== siteGen) return;
          const line = describeSessionSites(
            spans.filter((span) => span.sessionId === sessionIdAtConfirm)
          )?.line;
          if (!line) return;
          setLoggedSession((prev) => (prev && !prev.reflection ? { ...prev, reflection: line } : prev));
        });
      }
    }
    return true;
  };

  const handleKnownLog = async ({
    seconds = liveElapsed(),
    bounds,
    completed = false,
    celebrate = true,
  }: {
    seconds?: number;
    bounds?: { startedAt: number; endedAt: number };
    completed?: boolean;
    celebrate?: boolean;
  } = {}) => {
    // A deleted task leaves a classified timer with no row. Those hours still
    // have to be loggable; only an unclassified draft needs a task first.
    if (!canLogClassifiedTimer(session, isDraft)) return false;
    if (noteInput.trim() && !(await submitNote())) return false;
    return bankAndSummarize({
      seconds,
      bounds,
      task: activeTask,
      project: activeProject,
      client: activeClient,
      completed: completed && !!activeTask,
      celebrate,
    });
  };

  // A failed confirm used to create the draft's task again on the next try.
  const draftTaskId = useRef<string | null>(null);
  const draftConfirming = useRef(false);

  useEffect(() => {
    draftTaskId.current = null;
  }, [session?.id]);

  const handleDraftConfirm = async ({
    completed = false,
    celebrate = true,
  }: { completed?: boolean; celebrate?: boolean } = {}) => {
    if (draftConfirming.current) return;
    if (noteInput.trim() && !(await submitNote())) return;
    const errors: string[] = [];
    if (!draftTaskTitle.trim()) errors.push("Add a task name before this counts in your work log.");
    if (draftBillable === null) errors.push("Choose billable or non-billable.");
    setDraftErrors(errors);
    if (errors.length > 0) return;
    draftConfirming.current = true;
    try {
      const seconds = liveElapsed();
      const title = draftTaskTitle.trim();
      const projectId = draftProjectId || null;
      const existing = draftTaskId.current
        ? useApp.getState().tasks.find((task) => task.id === draftTaskId.current)
        : undefined;
      const task =
        existing ??
        (await addTask({
          title,
          projectId,
          urgency: "normal",
          estimateMinutes: estimateSec > 0 ? Math.round(estimateSec / 60) : undefined,
        }));
      draftTaskId.current = task.id;
      if (existing && (existing.title !== title || (existing.projectId || null) !== projectId)) {
        await updateTask(existing.id, { title, projectId });
      }
      const classified = await classifyDraftSession(task.id, draftProjectId, draftBillable ?? false);
      if (!classified) return;
      const projectSnapshot = projects.find((project) => project.id === draftProjectId);
      const clientSnapshot = projectSnapshot?.clientId ? clients.find((client) => client.id === projectSnapshot.clientId) : undefined;
      await bankAndSummarize({
        seconds,
        task,
        project: projectSnapshot,
        client: clientSnapshot,
        completed,
        celebrate,
        includeCleanDraftReflection: true,
      });
    } catch (err) {
      setDraftErrors([
        err instanceof Error && err.message ? err.message : "Could not save this draft.",
      ]);
    } finally {
      draftConfirming.current = false;
    }
  };

  const openAdjust = () => {
    if (!session) return;
    const start = session.startedAt;
    const end = session.frozenAt ?? Date.now();
    setAdjustStart(toTimeInput(start));
    setAdjustEnd(toTimeInput(end));
    setAdjustDuration(String(Math.max(1, Math.round(liveElapsed() / 60))));
    setAdjustEditing(true);
  };

  const saveAdjust = async () => {
    if (!session) return;
    const bounds = boundsFromClockTimes(
      session.startedAt,
      adjustStart,
      adjustEnd,
      session.frozenAt ?? Date.now()
    );
    if (!bounds) {
      notify({
        title: "Check Started and Ended",
        description: "Ended has to be after Started.",
        tone: "error",
      });
      return;
    }
    const computed = workedSecondsBetweenClockTimes(session, adjustStart, adjustEnd);
    const wallSeconds = Math.round((bounds.endedAt - bounds.startedAt) / 1000);
    const seconds = adjustedLogSeconds(adjustDuration, computed, wallSeconds);
    if (seconds == null) {
      notify({
        title: "Minutes are longer than Started to Ended",
        description: "Shorten the minutes, or widen the clock window.",
        tone: "error",
      });
      return;
    }
    const logged = await handleKnownLog({ seconds, bounds, celebrate: false });
    if (logged) setAdjustEditing(false);
  };

  if (loggedSession) {
    return (
      <TaskFinishedState
        taskName={loggedSession.taskTitle}
        projectName={loggedSession.projectName}
        clientName={loggedSession.clientName}
        sessionDurationSeconds={loggedSession.seconds}
        totalLoggedSeconds={loggedSession.totalLoggedSeconds}
        notesCount={loggedSession.notesCount}
        sessionCount={loggedSession.sessionCount}
        projectProgressLabel={loggedSession.projectProgressLabel}
        reflection={loggedSession.reflection}
        isCompleted={loggedSession.isCompleted}
        onStartAnother={() => {
          siteSummaryGen.current += 1;
          setLoggedSession(null);
          setTaskId("");
          setProjectId("");
          setBillable(false);
          setEstimateMin("");
          setDraftSetup(false);
          setTaskQuery("");
          router.push("/timer");
        }}
        onViewWorkLog={() => router.push("/report")}
        onBackToDashboard={() => router.push("/")}
      />
    );
  }

  const setupProps = {
    projects: projectsForNewWork(projects, projectId),
    projectId,
    onProjectChange: (value: string) => {
      setProjectId(value);
      setBillable(billableForProject(projects, value));
    },
    onCreateProject: () => setProjectModalOpen(true),
    estimateMin,
    onEstimate: setEstimateMin,
    billable,
    onBillableChange: setBillable,
  };

  const adjustForm = (
    <div className={panelClass({ padding: "lg", className: "flex w-full flex-col gap-lg border-border" })}>
      <div className="grid grid-cols-2 gap-md sm:grid-cols-3">
        <LabelInput label="Started" type="time" value={adjustStart} onChange={(v) => { setAdjustStart(v); setAdjustDuration(String(Math.round((session ? workedSecondsBetweenClockTimes(session, v, adjustEnd) : durationBetweenClockTimes(Date.now(), v, adjustEnd)) / 60))); }} />
        <LabelInput label="Ended" type="time" value={adjustEnd} onChange={(v) => { setAdjustEnd(v); setAdjustDuration(String(Math.round((session ? workedSecondsBetweenClockTimes(session, adjustStart, v) : durationBetweenClockTimes(Date.now(), adjustStart, v)) / 60))); }} />
        <LabelInput label="Minutes" type="number" value={adjustDuration} onChange={setAdjustDuration} />
      </div>
      <div className="flex justify-end gap-sm">
        <Button size="sm" variant="ghost" onClick={() => setAdjustEditing(false)}>Cancel</Button>
        <Button size="sm" variant="primary" onClick={saveAdjust}>Log this time</Button>
      </div>
    </div>
  );

  // Shared by the normal panel and the Analog stage.
  const sessionHeader = session && (
    <SessionHeader
      task={activeTask}
      project={activeProject}
      clientName={activeClient?.name}
      isDraft={isDraft}
      isPaused={isPaused}
      isFinishing={isFinishing}
      billable={!!session.billable}
      projects={projectsForNewWork(projects, session.projectId)}
      tasks={tasks}
      onClassify={async (taskId, projectId, billable) => {
        await classifyDraftSession(taskId, projectId, billable);
      }}
    />
  );
  const sessionControls = !isFinishing && (
    <div className="w-full max-w-[400px]">
      {isPaused && confirmDiscard ? (
        <DiscardConfirm onKeep={() => setConfirmDiscard(false)} onDiscard={handleDiscardActive} />
      ) : (
        <div className="flex w-full gap-sm">
          <Button
            size="lg"
            variant="primary"
            className="min-h-11 flex-1 md:min-h-10"
            disabled={isPaused && idlePending}
            aria-label={isPaused ? (idlePending ? "Resolve idle time first" : "Resume session") : "Pause session"}
            onClick={() => { if (isPaused) resumeSession(); else pauseSession(); }}
          >
            {isPaused ? <Play size={16} /> : <Pause size={16} />}
            {isPaused ? "Resume" : "Pause"}
            <Kbd onAccent>Space</Kbd>
          </Button>
          <Button
            size="lg"
            variant="secondary"
            className="min-h-11 flex-1 border-border md:min-h-10"
            disabled={idlePending}
            aria-label={idlePending ? "Resolve idle time first" : "Finish session"}
            onClick={handleFinish}
          >
            <CheckCircle size={16} />
            Finish
            <Kbd>F</Kbd>
          </Button>
          {isPaused && (
            <Button
              size="lg"
              variant="danger"
              className="min-h-11 w-11 shrink-0 animate-fade-in px-0 md:min-h-10 md:w-10"
              aria-label="Discard session"
              title="Discard session"
              onClick={() => setConfirmDiscard(true)}
            >
              <Trash size={16} />
            </Button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <PageLayout>
      {!session && (
        <PageHeader
          title="Focus"
          subtitle={`${openTaskCount} open ${openTaskCount === 1 ? "task" : "tasks"} · ${todaySeconds > 0 ? `${formatDuration(todaySeconds)} logged today` : "Nothing logged today"}`}
          action={
            <>
              <Button variant="ghost" size="sm" className="min-h-11 md:min-h-8" onClick={() => router.push("/drafts")}>
                Drafts
                {draftSessions.length > 0 && <Badge>{draftSessions.length}</Badge>}
              </Button>
              <Button variant="secondary" size="sm" className="min-h-11 md:min-h-8" onClick={() => setTaskModalOpen(true)}>
                <Plus size={14} />
                New task
              </Button>
            </>
          }
        />
      )}

      {!session ? (
        <div data-focus-picker className="grid animate-fade-in items-start gap-xl xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex min-w-0 flex-col gap-lg">
            {/* Below xl there is no side rail, so a task-less start opens here. */}
            <div ref={setupRef} className="xl:hidden">
              {draftSetup ? (
                <SessionSetup {...setupProps} enterStarts onStart={handleStartDraft} onClear={clearSelection} />
              ) : (
                <Button
                  variant="secondary"
                  className="min-h-11 w-full md:min-h-9"
                  onClick={() => {
                    setTaskId("");
                    setDraftSetup(true);
                    setProjectId("");
                    setBillable(false);
                  }}
                >
                  <Timer size={16} />
                  Start without a task
                </Button>
              )}
            </div>

            <QuickPick
              tasks={openTasks}
              projects={projects}
              loading={!initialLoadComplete && tasks.length === 0}
              query={taskQuery}
              onQuery={setTaskQuery}
              selectedTaskId={taskId}
              onSelect={handleSelectTask}
              onStart={handleQuickStart}
              onClear={clearSelection}
              onCreate={() => setTaskModalOpen(true)}
              renderSetup={(t) => (
                <SetupControls {...setupProps} hasTask enterStarts onStart={() => handleQuickStart(t)} />
              )}
            />
          </div>

          <aside className="sticky top-0 hidden xl:block" aria-label="Session setup">
            <SessionSetup
              {...setupProps}
              task={activeTask}
              project={activeProject}
              enterStarts={!!activeTask || draftSetup}
              onStart={() => (activeTask ? handleQuickStart(activeTask) : handleStartDraft())}
              onClear={activeTask ? clearSelection : undefined}
            />
          </aside>
        </div>
      ) : (
        <>
        <div className="lcd-session grid animate-fade-in items-start gap-lg pb-20 xl:gap-xl xl:grid-cols-[minmax(0,1fr)_320px] xl:pb-0">
          <div className="flex min-w-0 flex-col gap-lg">
            {idleVisible && (
              <Panel as="div" padding="lg" className="flex flex-col gap-md sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-[14px] font-semibold text-text-primary">Still working?</p>
                  <p className="text-[13px] text-text-muted">This timer has been running for <LiveDuration session={session} />.</p>
                </div>
                <div className="flex flex-wrap gap-sm">
                  <Button size="sm" variant="secondary" className="border-border" onClick={() => setIdleVisible(false)}>Yes, keep tracking</Button>
                  <Button size="sm" variant="secondary" className="border-border" onClick={openAdjust}>I stopped earlier</Button>
                  <Button size="sm" variant="ghost" onClick={() => { if (warnUnsavedNote()) return; void saveSessionAsDraft().then((saved) => { if (saved) setSavedDraft(true); }); }}>Save as draft</Button>
                </div>
              </Panel>
            )}
            {adjustEditing && !isFinishing && adjustForm}

            {analog ? (
              <AnalogTimer
                session={session}
                plannedSeconds={estimateSec}
                paused={isPaused}
                finishing={isFinishing}
                longTitle={(activeTask?.title.length ?? 0) > 36}
                header={sessionHeader}
                controls={sessionControls}
              />
            ) : (
              <Panel padding="none" aria-label="Current session" className="flex min-h-[520px] flex-col xl:min-h-[max(600px,calc(100dvh-10rem))]">
                {sessionHeader}

                <div className="flex flex-1 flex-col items-center justify-center gap-3xl px-lg py-3xl">
                  <div className="relative flex h-[256px] w-[256px] items-center justify-center md:h-[320px] md:w-[320px]">
                    <div className="absolute left-1/2 top-1/2 origin-center -translate-x-1/2 -translate-y-1/2 scale-[0.8] md:scale-100">
                      <FocusRing session={session} estimateSec={estimateSec} isPaused={isPaused} isFinishing={isFinishing} />
                    </div>
                  </div>

                  {sessionControls}
                </div>
              </Panel>
            )}
          </div>

          <aside className="flex min-w-0 flex-col gap-lg" aria-label="Session details">
            <Panel padding="none">
              <dl className="flex flex-col divide-y divide-border-subtle px-lg">
                <DetailRow label="Started" value={formatWallTime(session.startedAt)} />
                <DetailRow label="Planned" value={estimateSec > 0 ? formatDuration(estimateSec) : "No limit"} />
                {!isDraft && <DetailRow label="Billing" value={session.billable ? "Billable" : "Non-billable"} />}
                {!isDraft && <DetailRow label="Logged before" value={loggedOnTaskSeconds > 0 ? formatDuration(loggedOnTaskSeconds) : "None yet"} />}
              </dl>
            </Panel>

            <SessionAiNotes session={session} includeLive />

            <Panel padding="lg" className="hidden flex-col gap-md xl:flex" aria-label="Session notes">
              <div className="flex items-center justify-between">
                <h2 className={ui.title}>Notes</h2>
                <Kbd>N</Kbd>
              </div>
              <NotesEditor
                inputRef={railNoteRef}
                startedAt={session.startedAt}
                notes={session.notes ?? []}
                noteInput={noteInput}
                noteWarning={noteWarning}
                onChangeNote={(v) => { setNoteInput(v); writeSessionNoteDraft(v); setNoteWarning(""); }}
                onSubmit={() => { void submitNote(); }}
                onEdit={updateSessionNote}
                onDelete={deleteSessionNote}
              />
            </Panel>
          </aside>
        </div>

          {showQuickNote && (
            <form
              className="fixed bottom-[calc(8.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-popover flex animate-dropdown-in gap-sm rounded-lg border border-border-subtle bg-surface-raised p-sm shadow-elevation-2 md:bottom-20 md:left-auto md:right-6 md:w-[280px]"
              onSubmit={(e) => { e.preventDefault(); void submitNote(); }}
            >
              <Input autoFocus placeholder="Add note..." value={noteInput} onChange={(e) => { setNoteInput(e.target.value); writeSessionNoteDraft(e.target.value); }} />
              <Button size="sm" variant="primary" className="h-9">Save</Button>
            </form>
          )}

          <button
            aria-label={noteCount > 0 ? `${noteCount} session notes` : "Add note"}
            title={noteCount > 0 ? `${noteCount} session notes` : "Add note"}
            onClick={() => setShowNotes(true)}
            className={panelClass({
              padding: "none",
              className: "fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-3 z-overlay flex h-11 max-w-[min(280px,calc(100vw-1.5rem))] items-center gap-sm rounded-control px-md shadow-elevation-2 transition-colors duration-fast hover:bg-surface-mid md:bottom-6 md:right-6 xl:hidden",
            })}
          >
            <PencilSimple size={14} className="shrink-0 text-text-muted" />
            <span className="min-w-0 truncate text-[13px] text-text-primary">
              {noteCount > 0 ? session.notes![noteCount - 1].text : "Notes"}
            </span>
            {noteCount > 0 ? <Badge>{noteCount}</Badge> : <Kbd>N</Kbd>}
          </button>

          <SessionNotesPanel
            open={showNotes}
            startedAt={session.startedAt}
            notes={session.notes ?? []}
            noteInput={noteInput}
            noteWarning={noteWarning}
            onChangeNote={(v) => { setNoteInput(v); writeSessionNoteDraft(v); setNoteWarning(""); }}
            onClose={() => setShowNotes(false)}
            onSubmit={() => { void submitNote(); }}
            onEdit={updateSessionNote}
            onDelete={deleteSessionNote}
          />
        {completionAlarmSessionId === session.id && !isFinishing && (
          <AlarmModal
            plannedMinutes={Math.round(estimateSec / 60)}
            taskTitle={activeTask?.title}
            onExtend={(minutes) => extendSession(minutes)}
            onContinue={() => { dismissCompletionAlarm(); resumeSession(); }}
            onFinish={() => { dismissCompletionAlarm(); handleFinish(); }}
          />
        )}
        <Modal
          open={isFinishing}
          onClose={() => undefined}
          dismissible={false}
          ariaLabel="Finish session"
          className="max-w-[480px]"
        >
          <FinishOverlay
            isDraft={isDraft}
            elapsed={elapsed}
            sessionStartedAt={session.startedAt}
            sessionEndedAt={session.frozenAt ?? Date.now()}
            task={activeTask}
            project={activeProject}
            billable={session.billable}
            projects={projectsForNewWork(projects, draftProjectId || session.projectId)}
            totalLoggedSeconds={loggedOnTaskSeconds + elapsed}
            sessionCount={loggedOnTask.length + 1}
            projectProgressLabel={projectProgressLabel(activeTask?.projectId, tasks) ?? ""}
            adjustForm={adjustEditing ? adjustForm : undefined}
            draftProjectId={draftProjectId}
            setDraftProjectId={setDraftProjectId}
            draftTaskTitle={draftTaskTitle}
            setDraftTaskTitle={setDraftTaskTitle}
            draftBillable={draftBillable}
            setDraftBillable={setDraftBillable}
            draftErrors={draftErrors}
            savedDraft={savedDraft}
            notes={session.notes ?? []}
            session={session}
            onAddNote={addSessionNote}
            onDeleteNote={deleteSessionNote}
            onFinished={() =>
              isDraft
                ? handleDraftConfirm({ completed: true, celebrate: true })
                : handleKnownLog({ completed: true, celebrate: true })
            }
            onContinueLater={() =>
              isDraft
                ? handleDraftConfirm({ completed: false, celebrate: true })
                : handleKnownLog({ completed: false, celebrate: true })
            }
            onSaveDraft={async () => {
              if (warnUnsavedNote()) return;
              if (await saveSessionAsDraft()) setSavedDraft(true);
            }}
            onDiscard={handleDiscardActive}
            onContinue={() => { void handleBackToTimer(); }}
            onAdjust={openAdjust}
          />
        </Modal>
        </>
      )}

      {!session && (
        <>
          <SessionAiNotes includeLive />
          <AddTaskModal open={taskModalOpen} onClose={() => setTaskModalOpen(false)} defaultProjectId={projectId || undefined} />
          <AddProjectModal open={projectModalOpen} onClose={() => setProjectModalOpen(false)} />
        </>
      )}
    </PageLayout>
  );
}

/**
 * The live clock: ring, countdown and elapsed time. The one part of this page
 * that re-renders every second, and only while the session is running.
 */
function FocusRing({
  session,
  estimateSec,
  isPaused,
  isFinishing,
}: {
  session: Session;
  estimateSec: number;
  isPaused: boolean;
  isFinishing: boolean;
}) {
  const now = useNow(1000, session.state === "running");
  const elapsed = elapsedSecondsFor(session, now);
  const isOvertime = estimateSec > 0 && elapsed > estimateSec;
  const remaining = estimateSec > 0 ? Math.max(estimateSec - elapsed, 0) : null;
  const progress = estimateSec > 0 ? Math.min(elapsed / estimateSec, 1) : 0;
  const focusRingOffset = FOCUS_RING_CIRC * (1 - progress);
  const center = FOCUS_RING_SIZE / 2;

  return (
    <div className={cn("relative flex items-center justify-center transition-opacity duration-base", isFinishing && "opacity-45")} style={{ width: FOCUS_RING_SIZE, height: FOCUS_RING_SIZE }}>
      <svg width={FOCUS_RING_SIZE} height={FOCUS_RING_SIZE} className="absolute inset-0 -rotate-90 overflow-visible" aria-hidden>
        <circle cx={center} cy={center} r={FOCUS_RING_R} fill="none" strokeWidth="6" stroke="var(--border)" className={estimateSec === 0 && session.state === "running" ? "animate-slow-pulse" : ""} />
        {/* Dial marks: one per minute of the hour, longer every fifth.
            pathLength makes one dash unit equal one mark. */}
        <circle cx={center} cy={center} r={FOCUS_RING_R - 14} fill="none" strokeWidth="4" stroke="var(--border)" pathLength={60} strokeDasharray="0.1 0.9" strokeDashoffset="0.05" />
        <circle cx={center} cy={center} r={FOCUS_RING_R - 16} fill="none" strokeWidth="8" stroke="var(--text-faint)" pathLength={60} strokeDasharray="0.12 4.88" strokeDashoffset="0.06" />
        {estimateSec > 0 && (
          <circle
            cx={center}
            cy={center}
            r={FOCUS_RING_R}
            fill="none"
            strokeWidth="6"
            stroke={isPaused ? "var(--text-faint)" : isOvertime ? "var(--error)" : "var(--accent)"}
            strokeLinecap="round"
            strokeDasharray={FOCUS_RING_CIRC}
            strokeDashoffset={focusRingOffset}
            style={{ transition: isPaused || isFinishing ? "none" : "stroke-dashoffset 1s linear, stroke 0.4s ease" }}
          />
        )}
        {isOvertime && !isPaused && <circle cx={center} cy={center} r={FOCUS_RING_R + 9} fill="none" strokeWidth="2" stroke="var(--error)" className="animate-slow-pulse" />}
      </svg>

      <TimerCenter elapsed={elapsed} estimateSec={estimateSec} remaining={remaining} isOvertime={isOvertime} isPaused={isPaused} />
    </div>
  );
}

/** Running time as words ("1h 5m"), kept current without re-rendering the page. */
function LiveDuration({ session }: { session: Session }) {
  const now = useNow(15_000, session.state === "running");
  return <>{formatDuration(elapsedSecondsFor(session, now))}</>;
}

function TimerCenter({ elapsed, estimateSec, remaining, isOvertime, isPaused }: { elapsed: number; estimateSec: number; remaining: number | null; isOvertime: boolean; isPaused: boolean }) {
  const display = estimateSec === 0
    ? formatHMS(elapsed)
    : isOvertime
      ? `+${formatMSS(elapsed - estimateSec)}`
      : formatMSS(remaining ?? 0);
  const caption = isPaused ? "Paused" : estimateSec === 0 ? "No limit set" : isOvertime ? "Overtime" : "left";

  return (
    <div className="z-10 flex flex-col items-center gap-2 text-center">
      {/* The dial's inner edge is 260px across. Anything longer than +00:00 steps down to fit. */}
      <span
        role="timer"
        className={cn(
          "font-sans font-semibold leading-none tracking-[-0.03em] tabular-nums",
          display.length > 6 ? "text-[52px]" : "text-[68px]",
          isOvertime && !isPaused ? "text-error" : "text-text-primary"
        )}
      >
        {display}
      </span>
      <span className="text-[14px] font-medium text-text-secondary">{caption}</span>
      {estimateSec > 0 && (
        <span className="text-[13px] tabular-nums text-text-muted">
          {formatMinSec(elapsed)} {isOvertime ? "total" : "worked"}
        </span>
      )}
    </div>
  );
}

/** What the timer is running against, and whether it is running. */
function SessionHeader({ task, project, clientName, isDraft, isPaused, isFinishing, billable, projects, tasks, onClassify }: { task?: Task; project?: Project; clientName?: string; isDraft: boolean; isPaused: boolean; isFinishing: boolean; billable: boolean; projects: Project[]; tasks: Task[]; onClassify: (taskId: string, projectId: string, billable: boolean) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [taskId, setTaskId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [draftBillable, setDraftBillable] = useState(billable);
  const [classifying, setClassifying] = useState(false);
  const selectedTask = tasks.find((t) => t.id === taskId);
  return (
    <header className="flex flex-col gap-md border-b border-border-subtle p-lg">
      <div className="flex items-center gap-md">
        <SetupMark project={isDraft ? undefined : project} />
        <div className="min-w-0 flex-1">
          <h1 className={cn(ui.sectionTitle, "truncate")} title={task?.title}>{isDraft ? "Draft session" : task?.title ?? "Untitled task"}</h1>
          <p className="truncate text-[13px] text-text-muted">
            {isDraft ? "Not counted until it has a task" : [project?.name ?? "No project", clientName].filter(Boolean).join(" · ")}
          </p>
        </div>
        {isDraft && (
          <Button size="sm" variant="secondary" className="hidden border-border sm:inline-flex" aria-expanded={open} onClick={() => setOpen((v) => !v)}>Add task and project</Button>
        )}
        <Badge variant={isPaused || isFinishing ? "default" : "success"} className="shrink-0 px-2 py-1 text-[12px]">
          <span className={cn("h-1.5 w-1.5 rounded-full", isPaused || isFinishing ? "bg-text-faint" : "bg-success")} aria-hidden />
          {isFinishing ? "Review" : isPaused ? "Paused" : "Running"}
        </Badge>
      </div>
      {isDraft && (
        <Button size="sm" variant="secondary" className="min-h-11 border-border sm:hidden" aria-expanded={open} onClick={() => setOpen((v) => !v)}>Add task and project</Button>
      )}
      {isDraft && open && (
        <div className="flex w-full animate-fade-up flex-col gap-sm sm:flex-row sm:items-center">
          <Select
            aria-label="Task"
            value={taskId}
            onChange={(e) => {
              const next = e.target.value;
              setTaskId(next);
              const t = tasks.find((item) => item.id === next);
              if (t) setProjectId(t.projectId ?? "");
            }}
            className="w-full"
            size="sm"
          >
            <option value="">Task</option>
            {tasks.filter((t) => {
              if (t.status === "done" || t.archived || t.deletedAt) return false;
              if (!t.projectId) return true;
              return projects.some((project) => project.id === t.projectId);
            }).map((t) => (
              <option key={t.id} value={t.id}>{t.title}</option>
            ))}
          </Select>
          <Select
            aria-label="Project"
            value={projectId || selectedTask?.projectId || ""}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full"
            size="sm"
          >
            <option value="">Project</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                <ProjectOptionLabel project={p} />
              </option>
            ))}
          </Select>
          <Switch checked={draftBillable} onChange={setDraftBillable} label="Billable" />
          <Button size="sm" variant="primary" className="min-h-11 shrink-0 md:min-h-8" disabled={!taskId || classifying} onClick={() => {
            const effectiveProjectId = projectId || selectedTask?.projectId || "";
            setClassifying(true);
            void onClassify(taskId, effectiveProjectId, draftBillable).finally(() => setClassifying(false));
          }}>Apply</Button>
        </div>
      )}
    </header>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-md text-[13px]">
      <dt className="text-text-muted">{label}</dt>
      <dd className="truncate font-medium tabular-nums text-text-primary">{value}</dd>
    </div>
  );
}

/** Asked before a session is thrown away, on the paused screen and in the finish dialog. */
function DiscardConfirm({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: (e?: React.MouseEvent) => void }) {
  return (
    <div role="group" aria-label="Discard this session?" className="flex animate-fade-up flex-col items-center gap-md">
      <p className="text-center text-[14px] font-medium text-text-primary">Discard this session? Time worked won&apos;t be logged.</p>
      <div className="flex w-full gap-sm">
        <Button autoFocus size="lg" variant="secondary" className="min-h-11 flex-1 border-border md:min-h-10" onClick={onKeep}>Keep session</Button>
        <Button size="lg" variant="danger" className="min-h-11 flex-1 border border-error-border md:min-h-10" onClick={onDiscard}><Trash size={16} />Discard</Button>
      </div>
    </div>
  );
}

/** Dial that closes once when the finish and time's-up dialogs open. */
function SessionSeal({ icon }: { icon: React.ReactNode }) {
  return (
    <div className="lcd-off relative mx-auto flex h-[72px] w-[72px] items-center justify-center rounded-full bg-accent-dim text-accent-hover" aria-hidden>
      <svg className="absolute inset-0 h-full w-full -rotate-90" viewBox="0 0 48 48" fill="none">
        <circle className="task-finished-ring" cx="24" cy="24" r="21" stroke="var(--accent)" strokeWidth="2" />
      </svg>
      {icon}
    </div>
  );
}

function FinishOverlay(props: {
  isDraft: boolean;
  elapsed: number;
  sessionStartedAt: number;
  sessionEndedAt: number;
  task?: Task;
  project?: Project;
  billable: boolean;
  projects: Project[];
  totalLoggedSeconds: number;
  sessionCount: number;
  projectProgressLabel: string;
  /** The time form, while open. Rendered here because the dialog covers the page. */
  adjustForm?: React.ReactNode;
  draftProjectId: string;
  setDraftProjectId: (v: string) => void;
  draftTaskTitle: string;
  setDraftTaskTitle: (v: string) => void;
  draftBillable: boolean | null;
  setDraftBillable: (v: boolean | null) => void;
  draftErrors: string[];
  savedDraft: boolean;
  notes: { id: string; timestamp: number; text: string }[];
  session: Session;
  onAddNote: (text: string) => Promise<boolean>;
  onDeleteNote: (id: string) => Promise<boolean> | void;
  onFinished: () => void;
  onContinueLater: () => void;
  onSaveDraft: () => void | Promise<void>;
  onDiscard: (e?: React.MouseEvent) => void;
  onContinue: () => void;
  onAdjust: () => void;
}) {
  const [finishNote, setFinishNote] = useState("");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const logging = useRef(false);

  const flushFinishNote = async () => {
    const text = finishNote.trim();
    if (!text) return true;
    const saved = await props.onAddNote(text);
    if (saved) {
      setFinishNote("");
      writeSessionNoteDraft("");
    }
    return saved;
  };

  const logSession = async (completed: boolean) => {
    if (logging.current) return;
    logging.current = true;
    try {
      if (!(await flushFinishNote())) return;
      if (completed) props.onFinished();
      else props.onContinueLater();
    } finally {
      logging.current = false;
    }
  };

  // Log time already saves a note typed in this sheet. Save as draft and
  // Back to timer used to leave that field behind, so the text disappeared.
  const leaveReview = async (next: () => void | Promise<void>) => {
    if (logging.current) return;
    logging.current = true;
    try {
      if (!(await flushFinishNote())) return;
      await next();
    } finally {
      logging.current = false;
    }
  };

  if (props.savedDraft) {
    return (
      <div className="flex w-full flex-col items-center gap-4 text-center">
        <h3 className="text-[18px] font-semibold text-text-primary">Saved to drafts</h3>
        <p className="text-[13px] text-text-muted">Confirm it later before it counts in reports. Drafts are removed after 7 days.</p>
        <Button variant="primary" onClick={() => window.location.assign("/drafts")}>Open drafts</Button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-col gap-xl">
      <div className="flex flex-col items-center gap-md text-center">
        <SessionSeal icon={<Timer size={28} />} />
        <div className="flex flex-col gap-xs">
          <h3 className="text-[22px] font-semibold tracking-[-0.01em] text-text-primary">Log this session?</h3>
          <p className="text-[13px] text-text-muted">
            {props.isDraft
              ? `You worked ${formatDuration(props.elapsed)}. Add a task name to log it.`
              : props.task
                ? "Logging keeps the task open unless you mark it done."
                : "Logging keeps these hours in your work log."}
          </p>
        </div>
      </div>

      {!props.isDraft ? (
        <div className={cn(ui.panelInset, "flex flex-col")}>
          <div className="flex items-center gap-md p-lg">
            <SetupMark project={props.project} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold text-text-primary" title={props.task?.title}>{props.task?.title ?? "Untitled task"}</p>
              <p className="truncate text-[12px] text-text-muted">{props.project?.name ?? "No project"} · {props.billable ? "Billable" : "Non-billable"}</p>
            </div>
            <span className={cn(ui.statValue, "shrink-0 text-[22px]")}>{formatHMS(props.elapsed)}</span>
          </div>
          <dl className="flex flex-col divide-y divide-border-subtle border-t border-border-subtle px-lg">
            <DetailRow
              label={finishWindowLabel(props.sessionStartedAt, props.sessionEndedAt, Date.now())}
              value={`${formatWallTime(props.sessionStartedAt)} – ${formatWallTime(props.sessionEndedAt)}`}
            />
            <DetailRow label="Task total" value={`${formatDuration(props.totalLoggedSeconds)} in ${props.sessionCount} ${props.sessionCount === 1 ? "session" : "sessions"}`} />
            {props.projectProgressLabel && <DetailRow label="Project" value={props.projectProgressLabel} />}
          </dl>
        </div>
      ) : (
        <div className="flex flex-col gap-md">
          <div className="grid gap-md sm:grid-cols-2">
            <Field label="Project">
              <Select
                value={props.draftProjectId}
                onChange={(e) => props.setDraftProjectId(e.target.value)}
                className="w-full"
                size="lg"
              >
                <option value="">No project</option>
                {props.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    <ProjectOptionLabel project={p} />
                  </option>
                ))}
              </Select>
            </Field>
            <LabelInput label="Task name" value={props.draftTaskTitle} onChange={props.setDraftTaskTitle} placeholder="What did you work on?" />
          </div>
          <div className="grid grid-cols-2 gap-xs" role="group" aria-label="Billing">
            <button type="button" className={choiceClass(props.draftBillable === true)} aria-pressed={props.draftBillable === true} onClick={() => props.setDraftBillable(true)}>Billable</button>
            <button type="button" className={choiceClass(props.draftBillable === false)} aria-pressed={props.draftBillable === false} onClick={() => props.setDraftBillable(false)}>Non-billable</button>
          </div>
          {props.draftErrors.length > 0 && <div role="alert" className="flex flex-col gap-1 text-[12px] text-error">{props.draftErrors.map((e) => <p key={e}>{e}</p>)}</div>}
        </div>
      )}

      {props.adjustForm ?? (confirmDiscard ? (
        <DiscardConfirm onKeep={() => setConfirmDiscard(false)} onDiscard={props.onDiscard} />
      ) : (
        <div className="flex flex-col gap-sm">
          <div className="flex flex-col gap-sm sm:flex-row">
            <Button size="lg" variant="primary" className="min-h-11 sm:min-h-10 sm:flex-1" onClick={() => { void logSession(false); }}>
              Log time
            </Button>
            {props.task && (
              <Button size="lg" variant="secondary" className="min-h-11 border-border sm:min-h-10 sm:flex-1" onClick={() => { void logSession(true); }}>
                <CheckCircle size={16} />Log and mark done
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-xs">
            <Button size="xs" variant="ghost" className="min-h-11 sm:min-h-7" onClick={() => { void leaveReview(props.onContinue); }}>Back to timer</Button>
            {props.isDraft ? (
              <Button size="xs" variant="ghost" className="min-h-11 sm:min-h-7" onClick={() => { void leaveReview(props.onSaveDraft); }}>Save as draft</Button>
            ) : (
              <Button size="xs" variant="ghost" className="min-h-11 sm:min-h-7" onClick={props.onAdjust}>Adjust time</Button>
            )}
            <Button size="xs" variant="danger" className="min-h-11 sm:min-h-7" onClick={() => setConfirmDiscard(true)}>Discard</Button>
          </div>
        </div>
      ))}

      <SessionAiNotes session={props.session} />

      <div className="flex flex-col gap-sm border-t border-border-subtle pt-lg">
        <SessionBrowserSites variant="finish" />
        <h4 className="text-[13px] font-semibold text-text-primary">Notes</h4>

        {props.notes.length > 0 && (
          <ul className="flex max-h-[120px] flex-col gap-xs overflow-y-auto">
            {props.notes.map((note) => (
              <li key={note.id} className="group flex min-h-8 items-center justify-between gap-sm rounded-control bg-surface-mid px-md py-xs text-[13px]">
                <span className="truncate text-text-secondary" title={note.text}>{note.text}</span>
                <button
                  type="button"
                  aria-label="Delete note"
                  onClick={() => props.onDeleteNote(note.id)}
                  className="rounded-xs text-text-muted opacity-100 transition-[color,opacity] duration-fast hover:text-error focus-ring md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100"
                >
                  <Trash size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex gap-sm">
          <Input
            placeholder="Add a note"
            aria-label="Add a note"
            value={finishNote}
            onChange={(e) => {
              setFinishNote(e.target.value);
              // The pet can confirm this review without the sheet. Keep the
              // typed text where confirm and save-as-draft already look.
              writeSessionNoteDraft(e.target.value);
            }}
            className="h-11 min-w-0 flex-1 text-[13px] md:h-9"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (finishNote.trim()) void flushFinishNote();
              }
            }}
          />
          <Button
            type="button"
            variant="secondary"
            className="h-11 border-border md:h-9"
            disabled={!finishNote.trim()}
            onClick={() => { void flushFinishNote(); }}
          >
            Add
          </Button>
        </div>
      </div>
    </div>
  );
}

type NotesEditorProps = {
  startedAt: number;
  notes: { id: string; timestamp: number; text: string }[];
  noteInput: string;
  noteWarning: string;
  onChangeNote: (v: string) => void;
  onSubmit: () => void;
  onEdit: (id: string, text: string) => Promise<boolean> | void;
  onDelete: (id: string) => Promise<boolean> | void;
  inputRef?: React.Ref<HTMLTextAreaElement>;
};

/** Composer and list. Shared by the side rail and the narrow-screen sheet. */
function NotesEditor({ startedAt, notes, noteInput, noteWarning, onChangeNote, onSubmit, onEdit, onDelete, inputRef }: NotesEditorProps) {
  return (
    <>
      <form className="flex flex-col gap-sm" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        <Textarea
          ref={inputRef}
          aria-label="Add a note"
          placeholder="Add a note"
          value={noteInput}
          onChange={(e) => onChangeNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onSubmit();
            if (e.key === "Escape") e.currentTarget.blur();
          }}
        />
        {noteWarning && <p role="alert" className="text-[12px] text-error">{noteWarning}</p>}
        <div className="flex flex-wrap gap-xs">
          {["Blocker", "Decision", "Follow-up", "Client feedback"].map((chip) => (
            <button
              key={chip}
              type="button"
              className="min-h-8 rounded-full bg-surface-mid px-2.5 text-[12px] text-text-muted transition-colors duration-fast hover:text-text-primary md:min-h-6"
              onClick={() => onChangeNote(noteInput ? `${chip}: ${noteInput}` : `${chip}: `)}
            >
              {chip}
            </button>
          ))}
        </div>
        <Button size="sm" variant="secondary" className="min-h-11 border-border md:min-h-8" disabled={!noteInput.trim()}>Save note</Button>
      </form>
      {notes.length === 0 ? (
        <p className="text-[12px] text-text-muted">Notes are timestamped and added to your report.</p>
      ) : (
        <div className="flex max-h-[320px] flex-col gap-sm overflow-y-auto">
          {notes.map((note) => (
            <NoteRow key={note.id} note={note} startedAt={startedAt} onEdit={onEdit} onDelete={onDelete} />
          ))}
        </div>
      )}
    </>
  );
}

function SessionNotesPanel({ open, onClose, ...editor }: NotesEditorProps & { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} variant="sheet" ariaLabel="Session notes" className="flex max-w-[340px] flex-col gap-3 p-4">
      <div className="flex items-center justify-between gap-md">
        <h3 className={ui.sectionTitle}>Notes</h3>
        <Button size="icon-sm" variant="ghost" className="min-h-11 min-w-11 md:min-h-8 md:min-w-8" onClick={onClose} aria-label="Close notes"><X size={16} /></Button>
      </div>
      <NotesEditor {...editor} />
    </Modal>
  );
}

/**
 * One session note. Edits inline instead of in the browser's prompt(), which
 * was unstyled and froze the page while open.
 */
function NoteRow({
  note,
  startedAt,
  onEdit,
  onDelete,
}: {
  note: { id: string; timestamp: number; text: string };
  startedAt: number;
  onEdit: (id: string, text: string) => Promise<boolean> | void;
  onDelete: (id: string) => Promise<boolean> | void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.text);

  const save = async () => {
    if (!draft.trim()) return;
    const saved = await onEdit(note.id, draft);
    if (saved === false) return;
    setEditing(false);
  };

  if (editing) {
    return (
      <form
        className="flex flex-col gap-2 rounded-lg p-3"
        style={{ background: "var(--surface-mid)", border: "1px solid var(--border)" }}
        onSubmit={(e) => { e.preventDefault(); void save(); }}
      >
        <Textarea
          autoFocus
          aria-label="Edit note"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") { e.stopPropagation(); setDraft(note.text); setEditing(false); }
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void save();
          }}
        />
        <div className="flex justify-end gap-sm">
          <Button type="button" size="xs" variant="ghost" onClick={() => { setDraft(note.text); setEditing(false); }}>Cancel</Button>
          <Button type="submit" size="xs" variant="primary" disabled={!draft.trim()}>Save</Button>
        </div>
      </form>
    );
  }

  return (
    <div className="group rounded-lg p-3" style={{ background: "var(--surface-mid)", border: "1px solid var(--border-subtle)" }}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12px] text-text-primary"><span className="font-mono text-text-faint">{formatHMS(noteElapsedSeconds(note.timestamp, startedAt))}</span> — {note.text}</p>
        <div className="flex gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <button className="rounded-xs text-text-muted hover:text-text-primary focus-ring" onClick={() => { setDraft(note.text); setEditing(true); }} aria-label="Edit note"><PencilSimple size={13} /></button>
          <button className="rounded-xs text-text-muted hover:text-error focus-ring" onClick={() => onDelete(note.id)} aria-label="Delete note"><Trash size={13} /></button>
        </div>
      </div>
    </div>
  );
}

function Kbd({ children, onAccent = false }: { children: React.ReactNode; onAccent?: boolean }) {
  return (
    <kbd
      aria-hidden
      className={cn(
        "hidden rounded-xs px-1.5 py-0.5 font-sans text-[11px] font-medium leading-none sm:inline-block",
        onAccent
          ? "bg-[color-mix(in_srgb,var(--on-accent)_20%,transparent)] text-[var(--on-accent)]"
          : "border border-border-subtle bg-surface-mid text-text-muted"
      )}
    >
      {children}
    </kbd>
  );
}

/** One option in a small either/or group: durations, billing. */
function choiceClass(selected: boolean) {
  return cn(
    "h-11 rounded-control border text-[13px] font-medium tabular-nums transition-colors duration-fast ease-out-soft focus-ring md:h-9",
    selected
      ? "border-accent bg-accent-dim text-text-primary"
      : "border-border bg-transparent text-text-secondary hover:bg-surface-mid hover:text-text-primary"
  );
}

function DurationPicker({ estimateMin, onChange }: { estimateMin: string; onChange: (value: string) => void }) {
  const presets = [15, 25, 30, 45, 60, 90];
  const open = !estimateMin || Number(estimateMin) <= 0;
  const custom = !open && !presets.includes(Number(estimateMin));
  return (
    <div className="grid grid-cols-4 gap-xs" role="group" aria-label="Duration">
      <button type="button" onClick={() => onChange("")} className={choiceClass(open)} aria-pressed={open}>
        Open
      </button>
      {presets.map((m) => {
        const selected = estimateMin === String(m);
        return (
          <button
            key={m}
            type="button"
            onClick={() => onChange(selected ? "" : String(m))}
            className={choiceClass(selected)}
            aria-pressed={selected}
          >
            {m}m
          </button>
        );
      })}
      <Input
        className={cn(choiceClass(custom), "px-1 text-center placeholder:text-text-muted")}
        type="number"
        min="1"
        max="480"
        placeholder="Custom"
        aria-label="Custom minutes"
        value={custom ? estimateMin : ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

type SetupProps = {
  projects: Project[];
  projectId: string;
  onProjectChange: (value: string) => void;
  onCreateProject: () => void;
  estimateMin: string;
  onEstimate: (value: string) => void;
  billable: boolean;
  onBillableChange: (value: boolean) => void;
  /** Whether the page's Enter shortcut would start this right now. */
  enterStarts?: boolean;
  onStart: () => void;
};

/** Duration, billing and the start button. A task brings its own project. */
function SetupControls({ hasTask = false, enterStarts, ...props }: SetupProps & { hasTask?: boolean }) {
  return (
    <div className="flex flex-col gap-lg p-lg">
      {!hasTask && (
        <EntitySelectPill
          value={props.projectId}
          onChange={props.onProjectChange}
          placeholder="Project"
          items={[
            { value: "", label: "No project" },
            ...props.projects.map((p) => ({
              value: p.id,
              label: p.name,
              leading: <ProjectMark project={p} size={16} />,
            })),
          ]}
          createLabel="Create project"
          onCreate={props.onCreateProject}
        />
      )}
      <DurationPicker estimateMin={props.estimateMin} onChange={props.onEstimate} />
      <div className="flex min-h-11 items-center justify-between gap-md md:min-h-6">
        <span className="text-[13px] text-text-secondary">Billable</span>
        <Switch checked={props.billable} onChange={props.onBillableChange} label="Billable" />
      </div>
      <Button type="button" size="lg" variant="primary" className="min-h-11 w-full md:min-h-10" onClick={props.onStart}>
        <Play size={16} />
        {hasTask ? "Start focus" : "Start without a task"}
        {enterStarts && <Kbd onAccent>Enter</Kbd>}
      </Button>
    </div>
  );
}

/** Project icon at header size, or a timer mark when there is no project. */
function SetupMark({ project }: { project?: Project }) {
  if (project) return <ProjectMark project={project} size={36} />;
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-surface-mid text-text-muted" aria-hidden>
      <Timer size={18} />
    </span>
  );
}

/** The session about to start: what it is for, how long, and the button. */
function SessionSetup({ task, project, onClear, ...props }: SetupProps & { task?: Task; project?: Project; onClear?: () => void }) {
  const analog = useAnalog();
  const minutes = Math.max(0, Number(props.estimateMin) || 0);
  return (
    <Panel as="div" padding="none">
      <div className="flex items-center gap-md p-lg">
        <SetupMark project={project} />
        <div className="min-w-0 flex-1">
          <h2 className={cn(ui.title, "line-clamp-2")}>{task?.title ?? "No task selected"}</h2>
          <p className="text-[12px] text-text-muted">{task ? project?.name ?? "No project" : "Pick one, or save the time as a draft"}</p>
        </div>
        {onClear && (
          <Button size="icon-xs" variant="ghost" className="min-h-11 min-w-11 md:min-h-7 md:min-w-7" aria-label="Clear selection" onClick={onClear}>
            <X size={14} />
          </Button>
        )}
      </div>
      {analog ? <AnalogSetup minutes={minutes} /> : (
        <div className="flex flex-col items-center gap-sm border-y border-border-subtle px-lg py-2xl">
          <span className="font-sans text-[52px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-text-primary">
            {formatMSS(minutes * 60)}
          </span>
          <span className="text-[13px] text-text-muted">{minutes > 0 ? "Counts down" : "Counts up, no limit"}</span>
        </div>
      )}
      <SetupControls hasTask={!!task} {...props} />
    </Panel>
  );
}

function QuickPick({
  tasks,
  projects,
  loading,
  query,
  onQuery,
  selectedTaskId,
  onSelect,
  onStart,
  onClear,
  onCreate,
  renderSetup,
}: {
  tasks: Task[];
  projects: Project[];
  loading: boolean;
  query: string;
  onQuery: (value: string) => void;
  selectedTaskId: string;
  onSelect: (task: Task) => void;
  onStart: (task: Task) => void;
  onClear: () => void;
  onCreate: () => void;
  /** Setup shown under the selected row when there is no side rail. */
  renderSetup: (task: Task) => React.ReactNode;
}) {
  const projectsById = useMemo(() => indexById(projects), [projects]);
  const groups = [
    { label: "In progress", items: tasks.filter((task) => task.status === "doing") },
    { label: "To do", items: tasks.filter((task) => task.status !== "doing") },
  ].filter((group) => group.items.length > 0);

  return (
    <section className="flex flex-col gap-md" aria-label="Tasks">
      <label className="relative block">
        <MagnifyingGlass size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
        <Input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search tasks or projects"
          aria-label="Search tasks or projects"
          className="h-11 pl-9 md:h-9"
        />
      </label>
      {loading ? (
        <WorkspaceLoading>
          <SkeletonRows rows={6} rowClassName="h-12" />
        </WorkspaceLoading>
      ) : tasks.length === 0 ? (
        <Panel as="div" padding="none">
          {query.trim() ? (
            <EmptyState
              icon={<MagnifyingGlass size={20} />}
              title="No tasks match that search"
              description="Try a different task or project name."
              action={{ label: "Clear search", onClick: () => onQuery("") }}
            />
          ) : (
            <EmptyState
              icon={<AnalogSpot kind="tasks"><Timer size={20} /></AnalogSpot>}
              title="No open tasks"
              description="Create a task to track time against it, or start without one."
              action={{ label: "New task", onClick: onCreate }}
            />
          )}
        </Panel>
      ) : (
        <Panel as="div" padding="none" className="overflow-hidden">
          {groups.map((group) => (
            <div key={group.label} className="border-t border-border-subtle first:border-t-0">
              <h2 className="bg-canvas px-lg py-sm text-[12px] font-semibold text-text-secondary">
                {group.label}
                <span className="ml-1.5 font-medium tabular-nums text-text-muted">{group.items.length}</span>
              </h2>
              {group.items.map((t) => {
                const proj = t.projectId ? projectsById.get(t.projectId) : undefined;
                const selected = t.id === selectedTaskId;
                return (
                  <div
                    key={t.id}
                    className={cn("group border-t border-border-subtle transition-colors duration-fast", selected ? "bg-accent-dim" : "hover:bg-surface-mid")}
                    style={selected ? { boxShadow: "inset 2px 0 0 var(--accent)" } : undefined}
                  >
                    <div className="flex min-h-12 items-center gap-sm pl-lg pr-sm">
                      <button
                        type="button"
                        onClick={() => (selected ? onClear() : onSelect(t))}
                        // Not aria-pressed: Analog fills pressed buttons with ink,
                        // which hides the coloured text inside this row.
                        aria-current={selected ? "true" : undefined}
                        className="flex min-h-12 min-w-0 flex-1 items-center gap-md text-left focus-ring-inset"
                      >
                        <UrgencyDot urgency={t.urgency} size={8} />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-[14px] font-medium text-text-primary" title={t.title}>{t.title}</span>
                          {proj && <span className="truncate text-[12px] text-text-muted md:hidden">{proj.name}</span>}
                        </span>
                        <span className="hidden w-[160px] shrink-0 items-center gap-sm text-[13px] text-text-muted md:flex">
                          {proj && <ProjectMark project={proj} size={18} />}
                          <span className="truncate">{proj?.name ?? "No project"}</span>
                        </span>
                        <span className="w-10 shrink-0 text-right text-[13px] tabular-nums text-text-muted">
                          {t.estimateMinutes ? `${t.estimateMinutes}m` : ""}
                        </span>
                      </button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={`Start ${t.title}`}
                        className={cn("min-h-11 shrink-0 group-hover:text-text-primary md:min-h-8", selected && "text-text-primary")}
                        onClick={() => onStart(t)}
                      >
                        <Play size={14} />
                        Start
                      </Button>
                    </div>
                    {selected && (
                      <div className="animate-fade-up border-t border-border-subtle bg-surface-raised xl:hidden">{renderSetup(t)}</div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </Panel>
      )}
    </section>
  );
}

function EntitySelectPill({
  value,
  onChange,
  placeholder,
  items,
  createLabel,
  onCreate,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  items: { value: string; label: string; meta?: string; leading?: React.ReactNode }[];
  createLabel: string;
  onCreate: () => void;
}) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLButtonElement>(null);
  const selected = items.find((item) => item.value === value);

  return (
    <div>
      <button
        ref={anchorRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="inline-flex h-11 w-full min-w-[160px] items-center justify-between gap-2 rounded-control border border-border bg-surface-raised px-3 text-[13px] font-medium text-text-primary transition duration-fast hover:bg-surface-mid active:scale-[0.98] btn-interactive focus-ring md:h-9"
      >
        <span className="flex min-w-0 items-center gap-2">
          {selected?.leading}
          <span className="truncate">{selected?.label ?? placeholder}</span>
        </span>
        <CaretDown
          size={12}
          className={`shrink-0 text-text-faint transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>

      <AnchoredOverlay
        open={open}
        anchorRef={anchorRef}
        onClose={() => setOpen(false)}
        minWidth={260}
        maxHeight={320}
        padded={false}
        className="overflow-hidden rounded-xl border-border"
      >
          <div className="max-h-[280px] overflow-y-auto py-1">
            {items.length === 0 ? (
              <p className="px-3 py-3 text-[12px] text-text-muted">No options yet.</p>
            ) : (
              items.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => {
                    onChange(item.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors ${
                    item.value === value
                      ? "bg-surface-mid text-text-primary"
                      : "text-text-secondary hover:bg-surface-mid hover:text-text-primary"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2 text-[13px]">
                    {item.leading}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.meta && <span className="shrink-0 text-[11px] text-text-faint">{item.meta}</span>}
                </button>
              ))
            )}
          </div>
          <div className="border-t border-border-subtle p-1">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onCreate();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-text-secondary transition-colors hover:bg-surface-mid hover:text-text-primary"
            >
              <Plus size={13} />
              {createLabel}
            </button>
          </div>
      </AnchoredOverlay>
    </div>
  );
}

function LabelInput({ label, value, onChange, type = "text", placeholder }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string }) {
  return (
    <Field label={label}>
      <Input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </Field>
  );
}

function AlarmModal({
  plannedMinutes,
  taskTitle,
  onExtend,
  onContinue,
  onFinish,
}: {
  plannedMinutes: number;
  taskTitle?: string;
  onExtend: (minutes: number) => void;
  onContinue: () => void;
  onFinish: () => void;
}) {
  // Visual surface only — alarm audio and pet signals are owned by
  // DesktopShell, which keeps ringing until the alarm state clears.
  return (
    <Modal
      open
      onClose={onContinue}
      dismissible={false}
      ariaLabel="Time's up"
      className="flex max-w-[420px] flex-col gap-xl text-center"
    >
      <SessionSeal icon={<BellRinging size={28} />} />

      <div className="flex flex-col gap-xs">
        <h2 className="text-[24px] font-semibold tracking-[-0.01em] text-text-primary">Time&apos;s up</h2>
        <p className="text-[14px] text-text-muted">
          {taskTitle ? <><span className="font-medium text-text-primary">{taskTitle}</span> · </> : ""}
          {plannedMinutes}m session complete
        </p>
      </div>

      <div className="flex w-full flex-col gap-sm">
        <Button size="lg" variant="primary" className="min-h-11 md:min-h-10" onClick={onFinish}>
          <CheckCircle size={16} />Finish session
        </Button>
        <Button size="lg" variant="secondary" className="min-h-11 border-border md:min-h-10" onClick={onContinue}>
          <Play size={16} />Keep going
        </Button>
      </div>

      <div className="flex flex-col gap-sm border-t border-border-subtle pt-lg">
        <span className="text-[13px] text-text-muted">Add more time</span>
        <div className="grid grid-cols-3 gap-xs">
          {[5, 10, 25].map((minutes) => (
            <button key={minutes} type="button" className={choiceClass(false)} onClick={() => onExtend(minutes)}>
              +{minutes}m
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
