"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
} from "@/components/ui/icon";
import { useApp } from "@/lib/store-supabase";
import { PetSprite } from "@/components/PetSprite";
import { readCustomMascot } from "@/lib/mascot-custom";
import { cn } from "@/lib/utils";
import { panelClass } from "@/components/ui/system";
import { resolvePetMascot, useAnalog } from "@/lib/use-analog";
import { formatDuration, formatHMS, formatMinSec, formatMSS, formatWallTime } from "@/lib/format";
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
import { IdleRecoveryCard } from "@/components/IdleRecoveryCard";
import { SessionAiNotes } from "@/components/SessionAiNotes";
import type { Project, Session, Task } from "@/lib/types";
import { describeSessionSites } from "@/lib/browser-activity";
import { getAppUsageSummary, isDesktop } from "@/lib/desktop";
import { elapsedSecondsFor } from "@/lib/session-timeline";
import { SessionBrowserSites } from "@/components/SessionBrowserSites";
import { useNow } from "@/lib/use-now";
import { Modal } from "@/components/ui/modal";
import { AnchoredOverlay } from "@/components/ui/anchored-overlay";
import { ErrorBoundary } from "@/components/ErrorBoundary";

/**
 * Sprite sheet for a user-uploaded mascot, or `null` for the stock ones.
 *
 * The finish-screen jump reuses `animate-pet-jump-kettle`, whose keyframes are
 * already written against a v1 8x9 sheet (1536x1872, row 4, 5 frames) — the
 * exact geometry a custom mascot uses. So only the image needs swapping; the
 * animation carries over unchanged.
 *
 * Read after mount, not during render: the atlas lives in localStorage, and
 * touching it on the server would break the prerender.
 */
function useCustomMascotSheet(activeMascot: string): string | null {
  const [sheet, setSheet] = useState<string | null>(null);
  useEffect(() => {
    if (activeMascot !== "custom") {
      setSheet(null);
      return;
    }
    setSheet(readCustomMascot()?.dataUrl ?? null);
  }, [activeMascot]);
  return sheet;
}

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

function timeInputToToday(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  const d = new Date();
  d.setHours(hours || 0, minutes || 0, 0, 0);
  return d.getTime();
}

function elapsedForSession(session: Session) {
  return elapsedSecondsFor(session);
}

function dayBoundsFor(timestamp: number) {
  const day = new Date(timestamp);
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  return { start, end: start + 86_400_000 };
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
  task: Task;
  project?: Project;
  notesCount: number;
  includeCleanDraftReflection?: boolean;
}) {
  const { start, end } = dayBoundsFor(logged.endedAt ?? Date.now());
  const todaySessions = sessions.filter((item) => {
    const ref = sessionReferenceTime(item);
    return ref >= start && ref < end;
  });
  const todayDrafts = todaySessions.filter((item) => item.state === "draft");
  if (includeCleanDraftReflection && todayDrafts.length === 0) return "No drafts left today.";

  if (notesCount > 0) {
    return `You captured ${notesCount} note${notesCount === 1 ? "" : "s"} for your report.`;
  }

  const confirmedToday = todaySessions.filter((item) => (item.state ?? "confirmed") === "confirmed");
  const longestToday = Math.max(...confirmedToday.map((item) => item.durationSeconds), 0);
  if (logged.durationSeconds >= longestToday && confirmedToday.length > 1) {
    return "This was your longest session today.";
  }

  if (project) {
    const projectSeconds = sessions
      .filter((item) => item.projectId === project.id && (item.state ?? "confirmed") === "confirmed")
      .reduce((total, item) => total + item.durationSeconds, 0);
    if (projectSeconds >= 10 * 3600 && projectSeconds - logged.durationSeconds < 10 * 3600) {
      return `${project.name} crossed 10 logged hours.`;
    }
  }

  const taskSessions = sessions.filter((item) => item.taskId === task.id && (item.state ?? "confirmed") === "confirmed");
  if (taskSessions.length > 1) {
    return `This task was completed after ${taskSessions.length} sessions.`;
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
  const setupRef = useRef<HTMLElement>(null);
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
    if (!session || typeof window === "undefined" || processedFinishParam.current) return;
    if (window.location.search.includes("finish=1") && session.state !== "finishing") {
      processedFinishParam.current = true;
      finishSession();
      const url = new URL(window.location.href);
      url.searchParams.delete("finish");
      window.history.replaceState({}, "", url.pathname + url.search);
    }
  }, [finishSession, session]);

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
  const isPaused = session?.state === "paused";
  const isDraft = !!session?.isDraft || !session?.taskId || !session?.projectId;
  const noteCount = session?.notes?.length ?? 0;
  const draftSessions = sessions.filter((item) => item.state === "draft");

  // Completion detection, auto-pause, and alarm audio are owned globally by
  // DesktopShell — this page only renders the AlarmModal surface.

  // "Still working?" after an hour of running. Scheduled for the moment the
  // hour is up rather than checked on every tick.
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
    if (!session) {
      if (e.key === "Escape") clearSelection();
      if (e.key === "Enter" && taskId) {
        const selected = tasks.find((task) => task.id === taskId);
        if (selected) void handleQuickStart(selected);
      }
      if (e.key === "Enter" && draftSetup && !taskId) void handleStartDraft();
      return;
    }
    if (session.state === "finishing") return;
    if (e.key === " ") {
      e.preventDefault();
      session.state === "running" ? pauseSession() : resumeSession();
    }
    if (e.key.toLowerCase() === "f" && (session.state === "running" || session.state === "paused")) handleFinish();
    if (e.key.toLowerCase() === "n") setShowQuickNote(true);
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

  const openTasks = useMemo(() => {
    const query = taskQuery.trim().toLowerCase();
    return tasks
      .filter((t) => t.status !== "done" && !t.archived && !t.deletedAt)
      .filter((t) => {
        if (!query) return true;
        const projectName = projects.find((p) => p.id === t.projectId)?.name ?? "";
        return t.title.toLowerCase().includes(query) || projectName.toLowerCase().includes(query);
      })
      .sort((a, b) => {
        const doing = Number(b.status === "doing") - Number(a.status === "doing");
        if (doing !== 0) return doing;
        return URGENCY_ORDER[a.urgency] - URGENCY_ORDER[b.urgency];
      });
  }, [tasks, projects, taskQuery]);

  // start*Session resolve to null on failure. Clicking "Start Focus" on a
  // network blip used to do nothing at all, with no explanation.
  const warnStartFailed = () =>
    notify({
      title: "Couldn't start the timer",
      description: "Nothing was recorded. Check your connection and try again.",
      tone: "error",
    });

  const handleStartDraft = async () => {
    audioReady.current = true;
    const est = Number(estimateMin) > 0 ? Number(estimateMin) : undefined;
    if (!(await startDraftSession(projectId, billable, est))) warnStartFailed();
  };

  const handleSelectTask = (t: Task) => {
    setDraftSetup(false);
    setTaskId(t.id);
    setProjectId(t.projectId ?? "");
    setBillable(false);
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
    const alreadySelected = taskId === t.id;
    handleSelectTask(t);
    audioReady.current = true;
    const chosen = alreadySelected
      ? (Number(estimateMin) > 0 ? Number(estimateMin) : 0)
      : t.estimateMinutes;
    if (!(await startSession(t.id, alreadySelected ? billable : false, chosen))) warnStartFailed();
  };

  const handleFinish = () => {
    if (noteInput.trim()) {
      setNoteWarning("You have an unsaved note. Save it or it will be discarded.");
      setShowNotes(true);
      return;
    }
    finishReturnPaused.current = session?.state === "paused";
    finishSession();
  };

  const handleBackToTimer = async () => {
    setSavedDraft(false);
    await resumeFromFinishing();
    if (finishReturnPaused.current) await pauseSession();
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
    task,
    project,
    client,
    completed,
    celebrate,
    includeCleanDraftReflection = false,
  }: {
    seconds: number;
    task: Task;
    project?: Project;
    client?: { name: string };
    completed: boolean;
    celebrate: boolean;
    includeCleanDraftReflection?: boolean;
  }) => {
    const notesCountSnapshot = session?.notes?.length ?? 0;
    const sessionIdAtConfirm = session?.id;
    const confirming = confirmSession(seconds);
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
    } else {
      const state = useApp.getState();
      const banked = state.sessions.find((item) => item.id === sessionIdAtConfirm && item.state === "confirmed");
      if (banked) {
        // The task is marked done only once the entry is accepted, but the
        // summary already counts it as done.
        const tasksForLabel = completed
          ? state.tasks.map((item) => (item.id === task.id ? { ...item, status: "done" as const } : item))
          : state.tasks;
        const taskSessions = state.sessions.filter(
          (item) => item.taskId === task.id && (item.state ?? "confirmed") === "confirmed"
        );
        setLoggedSession({
          seconds: banked.durationSeconds,
          taskId: task.id,
          taskTitle: task.title,
          projectName: project?.name,
          clientName: client?.name,
          totalLoggedSeconds: taskSessions.reduce((total, item) => total + item.durationSeconds, 0),
          notesCount: notesCountSnapshot,
          sessionCount: taskSessions.length,
          projectProgressLabel: projectProgressLabel(task.projectId, tasksForLabel),
          reflection: buildSessionReflection({
            logged: banked,
            sessions: state.sessions,
            task,
            project,
            notesCount: notesCountSnapshot,
            includeCleanDraftReflection,
          }),
          isCompleted: completed,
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
    }

    const logged = await confirming;
    if (!logged) {
      siteSummaryGen.current += 1;
      setLoggedSession(null);
      return;
    }
    if (completed) {
      // setTaskStatus reports its own failure; the entry is banked either way.
      await setTaskStatus(task.id, "done").catch(() => undefined);
    }
  };

  const handleKnownLog = async ({
    seconds = liveElapsed(),
    completed = false,
    celebrate = true,
  }: { seconds?: number; completed?: boolean; celebrate?: boolean } = {}) => {
    if (!activeTask) return;
    await bankAndSummarize({
      seconds,
      task: activeTask,
      project: activeProject,
      client: activeClient,
      completed,
      celebrate,
    });
  };

  const handleDraftConfirm = async ({
    completed = false,
    celebrate = true,
  }: { completed?: boolean; celebrate?: boolean } = {}) => {
    const errors: string[] = [];
    if (!draftProjectId) errors.push("Choose a project before confirming.");
    if (!draftTaskTitle.trim()) errors.push("Add a task name before this counts in your work log.");
    if (draftBillable === null) errors.push("Choose billable or non-billable.");
    setDraftErrors(errors);
    if (errors.length > 0) return;
    const seconds = liveElapsed();
    const task = await addTask({
      title: draftTaskTitle.trim(),
      projectId: draftProjectId,
      urgency: "normal",
      estimateMinutes: estimateSec > 0 ? Math.round(estimateSec / 60) : undefined,
    });
    classifyDraftSession(task.id, draftProjectId, draftBillable ?? false);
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
    const start = timeInputToToday(adjustStart);
    const end = timeInputToToday(adjustEnd);
    const computed = Math.max(0, Math.round((end - start) / 1000));
    await handleKnownLog({ seconds: Number(adjustDuration) > 0 ? Number(adjustDuration) * 60 : computed, celebrate: false });
    setAdjustEditing(false);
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

  return (
    <div className="flex w-full flex-col gap-[var(--content-gap)]">
      {/* Above everything: an unresolved idle gap is the one thing on this page
          that makes the ledger wrong if ignored. Renders nothing when clean. */}
      <ErrorBoundary label="Idle time">
        <IdleRecoveryCard />
      </ErrorBoundary>

      {!session && (
        <header className="flex items-end justify-between gap-3">
          <h1 className="text-[32px] font-semibold leading-[1.25] text-text-primary">Focus</h1>
          <span className="pb-1 text-[13px] tabular-nums text-text-muted">{openTasks.length} open</span>
        </header>
      )}

      {!session ? (
        <div className="flex animate-fade-in flex-col gap-4">
          <QuickPick
            tasks={openTasks}
            projects={projects}
            query={taskQuery}
            onQuery={setTaskQuery}
            selectedTaskId={taskId}
            estimateMin={estimateMin}
            billable={billable}
            onSelect={handleSelectTask}
            onStart={handleQuickStart}
            onEstimate={setEstimateMin}
            onBillableChange={setBillable}
            onClear={clearSelection}
            onCreate={() => setTaskModalOpen(true)}
            emptyLabel={taskQuery.trim() ? "No tasks match that search." : "No open tasks. Create one, or start without a task."}
          />

          {draftSetup && (
            <section ref={setupRef} className="flex animate-fade-up flex-col overflow-hidden rounded-lg border border-border-subtle bg-surface">
              <div className="flex min-h-11 items-center justify-between gap-3 border-b border-border-subtle px-4">
                <span className="text-[13px] font-medium text-text-primary">Draft</span>
                <button type="button" onClick={clearSelection} className="min-h-11 text-[13px] text-text-muted transition-colors duration-fast hover:text-text-primary sm:min-h-0">
                  Back to tasks
                </button>
              </div>
              <PropertyRow label="Project">
                <EntitySelectPill
                  value={projectId}
                  onChange={setProjectId}
                  placeholder="Project"
                  items={[
                    { value: "", label: "No project" },
                    ...projects.map((p) => ({
                      value: p.id,
                      label: p.name,
                      leading: <ProjectMark project={p} size={14} />,
                    })),
                  ]}
                  createLabel="Create project"
                  onCreate={() => setProjectModalOpen(true)}
                />
              </PropertyRow>
              <PropertyRow label="Duration" stack>
                <DurationPicker estimateMin={estimateMin} onChange={setEstimateMin} />
              </PropertyRow>
              <PropertyRow label="Billable">
                <BillableSwitch checked={billable} onChange={setBillable} hideLabel />
              </PropertyRow>
              <div className="flex items-center justify-end gap-3 border-t border-border-subtle px-4 py-3">
                <span className="hidden items-center gap-1.5 text-[12px] text-text-faint sm:inline-flex">
                  <Kbd>Enter</Kbd>
                  start
                </span>
                <Button onClick={handleStartDraft} variant="primary" size="sm" className="min-h-11 min-w-[120px] justify-center md:min-h-8">
                  <Play size={14} />
                  Start draft
                </Button>
              </div>
            </section>
          )}

          {!draftSetup && (
            <button
              type="button"
              onClick={() => {
                setTaskId("");
                setDraftSetup(true);
                setProjectId("");
                setBillable(false);
              }}
              className="flex min-h-11 items-center gap-2 rounded-lg border border-border-subtle bg-surface px-4 text-left text-[13px] text-text-muted transition-colors duration-fast hover:bg-surface-raised hover:text-text-primary"
            >
              <Plus size={14} />
              Start without a task
            </button>
          )}
        </div>
      ) : (
        <>
        <section className="relative flex min-h-[560px] animate-fade-in flex-col items-center justify-center gap-5 overflow-x-hidden px-4 pb-28 pt-6 md:gap-6 md:p-8">
          {idleVisible && (
            <div className={panelClass({ padding: "none", className: "flex w-full flex-col items-stretch gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between" })}>
              <div>
                <p className="text-[13px] font-semibold text-text-primary">Still working?</p>
                <p className="text-[12px] text-text-muted">This timer has been running for <LiveDuration session={session} />.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={() => setIdleVisible(false)}>Yes, keep tracking</Button>
                <Button size="sm" variant="secondary" onClick={openAdjust}>I stopped earlier</Button>
                <Button size="sm" variant="ghost" onClick={() => { saveSessionAsDraft(); setSavedDraft(true); }}>Save as draft</Button>
              </div>
            </div>
          )}

          <ActiveSentence
            task={activeTask}
            project={activeProject}
            clientName={activeClient?.name}
            billable={session.billable}
            isDraft={isDraft}
            isPaused={isPaused}
            projects={projects}
            tasks={tasks}
            onClassify={classifyDraftSession}
          />

          <div className="relative flex h-[230px] w-[230px] items-center justify-center sm:h-[288px] sm:w-[288px] md:h-[320px] md:w-[320px]">
            <div className="absolute left-1/2 top-1/2 origin-center -translate-x-1/2 -translate-y-1/2 scale-[0.72] sm:scale-90 md:scale-100">
              <FocusRing session={session} estimateSec={estimateSec} isPaused={isPaused} isFinishing={isFinishing} />
            </div>
          </div>

          {!isFinishing && (
            <div key={isPaused ? "paused" : "running"} className="flex w-full max-w-[320px] animate-fade-up flex-col items-center gap-3">
              {isPaused && confirmDiscard ? (
                <div className={panelClass({ padding: "none", className: "flex w-full flex-col items-center gap-3 px-4 py-4" })}>
                  <p className="text-center text-[13px] font-medium text-text-primary">Discard this session? Time worked won&apos;t be logged.</p>
                  <div className="flex w-full gap-2">
                    <Button variant="secondary" className="min-h-11 flex-1 justify-center md:min-h-9" onClick={() => setConfirmDiscard(false)}>Keep session</Button>
                    <Button variant="danger" className="min-h-11 flex-1 justify-center md:min-h-9" onClick={handleDiscardActive}><Trash size={14} />Discard</Button>
                  </div>
                </div>
              ) : isPaused ? (
                <div className="flex w-full flex-col items-center gap-2">
                  <Button variant="primary" className="min-h-11 w-full justify-center md:min-h-9" onClick={() => { setConfirmDiscard(false); resumeSession(); }}>
                    <Play size={15} />Resume
                  </Button>
                  <div className="flex w-full gap-2">
                    <Button variant="secondary" className="min-h-11 flex-1 justify-center md:min-h-9" onClick={handleFinish}><CheckCircle size={14} />Finish</Button>
                    <Button variant="ghost" className="min-h-11 flex-1 justify-center text-error md:min-h-9" onClick={() => setConfirmDiscard(true)}><Trash size={14} />Discard</Button>
                  </div>
                </div>
              ) : (
                <div className="flex w-full flex-col gap-2 sm:flex-row">
                  <Button variant="primary" className="min-h-11 w-full justify-center sm:flex-1 md:min-h-9" onClick={pauseSession}><Pause size={15} />Pause</Button>
                  <Button variant="secondary" className="min-h-11 w-full justify-center sm:flex-1 md:min-h-9" onClick={handleFinish}><CheckCircle size={15} />Finish</Button>
                </div>
              )}
              <p className="hidden items-center gap-3 text-[12px] text-text-faint sm:flex">
                <span className="inline-flex items-center gap-1.5"><Kbd>Space</Kbd>{isPaused ? "resume" : "pause"}</span>
                <span className="inline-flex items-center gap-1.5"><Kbd>F</Kbd>finish</span>
                <span className="inline-flex items-center gap-1.5"><Kbd>N</Kbd>note</span>
              </p>
            </div>
          )}

          <SessionAiNotes session={session} includeLive />

          {adjustEditing && (
            <div className={panelClass({ padding: "lg", className: "w-full max-w-[520px]" })}>
              <div className="grid grid-cols-3 gap-3">
                <LabelInput label="Started" type="time" value={adjustStart} onChange={(v) => { setAdjustStart(v); const diff = Math.max(0, timeInputToToday(adjustEnd) - timeInputToToday(v)); setAdjustDuration(String(Math.round(diff / 60000))); }} />
                <LabelInput label="Ended" type="time" value={adjustEnd} onChange={(v) => { setAdjustEnd(v); const diff = Math.max(0, timeInputToToday(v) - timeInputToToday(adjustStart)); setAdjustDuration(String(Math.round(diff / 60000))); }} />
                <LabelInput label="Duration" type="number" value={adjustDuration} onChange={setAdjustDuration} suffix="min" />
              </div>
              <div className="mt-lg flex justify-end gap-sm">
                <Button size="sm" variant="ghost" onClick={() => setAdjustEditing(false)}>Cancel</Button>
                <Button size="sm" variant="primary" onClick={saveAdjust}>Save</Button>
              </div>
            </div>
          )}

          {showQuickNote && (
            <form
              className="fixed bottom-[calc(8.5rem+env(safe-area-inset-bottom))] left-3 right-3 z-popover flex animate-dropdown-in gap-sm rounded-lg border border-border-subtle bg-surface-raised p-sm shadow-elevation-2 md:bottom-20 md:left-auto md:right-6 md:w-[280px]"
              onSubmit={(e) => { e.preventDefault(); addSessionNote(noteInput); setNoteInput(""); setShowQuickNote(false); }}
            >
              <Input autoFocus placeholder="Add note..." value={noteInput} onChange={(e) => setNoteInput(e.target.value)} />
              <Button size="sm" variant="primary">Save</Button>
            </form>
          )}

          <button
            aria-label={noteCount > 0 ? `${noteCount} session notes` : "Add note"}
            title={noteCount > 0 ? `${noteCount} session notes` : "Add note"}
            onClick={() => setShowNotes(true)}
            className={panelClass({
              padding: "none",
              className: "fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] right-3 z-overlay flex h-11 max-w-[min(280px,calc(100vw-1.5rem))] items-center gap-2 rounded-control px-3 shadow-elevation-2 transition-[background-color,border-color] duration-fast md:bottom-6 md:right-6",
            })}
          >
            <PencilSimple size={14} className="shrink-0 text-text-muted" />
            <span className="min-w-0 truncate text-[13px] text-text-primary">
              {noteCount > 0 ? session.notes![noteCount - 1].text : "Notes"}
              {noteCount > 0 ? ` · ${noteCount}` : ""}
            </span>
          </button>

          <SessionNotesPanel
            open={showNotes}
            notes={session.notes ?? []}
            noteInput={noteInput}
            noteWarning={noteWarning}
            onChangeNote={(v) => { setNoteInput(v); setNoteWarning(""); }}
            onClose={() => setShowNotes(false)}
            onSubmit={() => { addSessionNote(noteInput); setNoteInput(""); setNoteWarning(""); }}
            onEdit={updateSessionNote}
            onDelete={deleteSessionNote}
          />
        </section>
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
            projects={projects}
            activeMascot={resolvePetMascot(analog, preferences)}
            totalLoggedSeconds={
              sessions
                .filter((item) => item.taskId === session.taskId && (item.state ?? "confirmed") === "confirmed")
                .reduce((sum, item) => sum + item.durationSeconds, 0) + elapsed
            }
            sessionCount={
              sessions.filter((item) => item.taskId === session.taskId && (item.state ?? "confirmed") === "confirmed").length + 1
            }
            projectProgressLabel={projectProgressLabel(activeTask?.projectId, tasks) ?? ""}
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
              await saveSessionAsDraft();
              setSavedDraft(true);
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
          <button
            type="button"
            onClick={() => router.push("/drafts")}
            className="flex min-h-11 items-center justify-between rounded-lg px-1 text-[13px] text-text-muted transition-colors duration-fast hover:text-text-primary sm:min-h-8"
          >
            <span>Drafts</span>
            <span className="tabular-nums text-text-faint">{draftSessions.length > 0 ? draftSessions.length : ""}</span>
          </button>
          <AddTaskModal open={taskModalOpen} onClose={() => setTaskModalOpen(false)} defaultProjectId={projectId || undefined} />
          <AddProjectModal open={projectModalOpen} onClose={() => setProjectModalOpen(false)} />
        </>
      )}
    </div>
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

  return (
    <div className={`relative flex items-center justify-center transition-opacity duration-base ${isFinishing ? "opacity-45" : isPaused ? "opacity-70" : "opacity-100"}`} style={{ width: FOCUS_RING_SIZE, height: FOCUS_RING_SIZE }}>
      <svg width={FOCUS_RING_SIZE} height={FOCUS_RING_SIZE} className="absolute inset-0 -rotate-90">
        <circle cx={FOCUS_RING_SIZE / 2} cy={FOCUS_RING_SIZE / 2} r={FOCUS_RING_R} fill="none" strokeWidth="3" stroke="var(--surface-raised)" className={estimateSec === 0 && session.state === "running" ? "animate-slow-pulse" : ""} />
        {estimateSec > 0 && (
          <circle
            cx={FOCUS_RING_SIZE / 2}
            cy={FOCUS_RING_SIZE / 2}
            r={FOCUS_RING_R}
            fill="none"
            strokeWidth="6"
            stroke={isOvertime ? "var(--error)" : "var(--accent)"}
            strokeLinecap="round"
            strokeDasharray={FOCUS_RING_CIRC}
            strokeDashoffset={focusRingOffset}
            style={{ transition: isPaused || isFinishing ? "none" : "stroke-dashoffset 1s linear, stroke 0.4s ease" }}
          />
        )}
        {isOvertime && <circle cx={FOCUS_RING_SIZE / 2} cy={FOCUS_RING_SIZE / 2} r={FOCUS_RING_R + 9} fill="none" strokeWidth="2" stroke="var(--error)" className="animate-slow-pulse" />}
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
  const analog = useAnalog();
  if (analog && !isPaused) {
    const seconds = estimateSec === 0 ? elapsed : isOvertime ? elapsed - estimateSec : remaining ?? 0;
    return (
      <div className="z-10 flex flex-col items-center gap-2">
        <span className={cn("relative font-sans text-[56px] font-semibold leading-none tabular-nums",
          isOvertime ? "lcd-overtime bg-accent text-[var(--on-accent)]" : "text-text-primary")}>
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 text-right text-[var(--lcd-ghost)]">88:88:88</span>
          <span className="relative">{formatHMS(seconds)}</span>
        </span>
        <span className="text-[14px] font-medium text-text-muted">
          {estimateSec === 0 ? "Counting up · No estimate set" : isOvertime ? "Over" : "left"}
        </span>
        {estimateSec > 0 && <span className="text-[13px] text-text-faint">
          {formatMinSec(elapsed)} {isOvertime ? "total" : "worked"} · {Math.round(estimateSec / 60)}m planned
        </span>}
      </div>
    );
  }
  if (isPaused) {
    const pausedDisplay = estimateSec === 0
      ? formatHMS(elapsed)
      : isOvertime
        ? `+${formatMSS(elapsed - estimateSec)}`
        : formatMSS(remaining ?? 0);
    return (
      <div className="z-10 flex flex-col items-center gap-2 text-center">
        <span className="font-sans text-[68px] font-semibold tabular-nums leading-none text-text-primary">{pausedDisplay}</span>
        <span className="text-[13px] font-medium text-text-secondary">Paused</span>
      </div>
    );
  }
  if (estimateSec === 0) {
    return (
      <div className="z-10 flex flex-col items-center gap-2">
        <span className="font-sans text-[68px] font-semibold tabular-nums leading-none text-text-primary">{formatHMS(elapsed)}</span>
        <span className="text-[14px] text-text-muted">Counting up · No estimate set</span>
      </div>
    );
  }
  return (
    <div className="z-10 flex flex-col items-center gap-2">
      <span className="font-sans text-[68px] font-semibold tabular-nums leading-none" style={{ color: isOvertime ? "var(--error)" : "var(--text-primary)" }}>
        {isOvertime ? `+${formatMSS(elapsed - estimateSec)}` : `${formatMSS(remaining ?? 0)}`}
      </span>
      <span className="text-[14px] font-medium text-text-muted">{isOvertime ? "overtime" : "left"}</span>
      <span className="text-[13px] text-text-faint">{isOvertime ? `${formatMinSec(elapsed)} total` : `${formatMinSec(elapsed)} worked`} · {Math.round(estimateSec / 60)}m planned</span>
    </div>
  );
}

function ActiveSentence({ task, project, clientName, billable, isDraft, isPaused, projects, tasks, onClassify }: { task?: Task; project?: Project; clientName?: string; billable: boolean; isDraft: boolean; isPaused: boolean; projects: Project[]; tasks: Task[]; onClassify: (taskId: string, projectId: string, billable: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const [taskId, setTaskId] = useState("");
  const [projectId, setProjectId] = useState("");
  const selectedTask = tasks.find((t) => t.id === taskId);
  return (
    <div className="flex w-full max-w-[520px] flex-col items-center gap-1.5 text-center">
      <h2 className="text-[18px] font-semibold leading-tight text-text-primary">{isDraft ? "Draft session" : task?.title ?? "Untitled task"}</h2>
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[12px] text-text-muted">
        <span>{isDraft ? "Not counted yet" : project?.name ?? clientName ?? "No project"}</span>
        {!isDraft && (
          <>
            <span className="text-text-faint">·</span>
            <span>{billable ? "Billable" : "Non-billable"}</span>
          </>
        )}
        <span className="text-text-faint">·</span>
        <span className={isPaused ? "text-text-muted" : "text-success"}>{isPaused ? "Paused" : "Running"}</span>
      </div>
      {isDraft && (
        <>
          <Button size="sm" variant="ghost" className="min-h-11 md:min-h-8" onClick={() => setOpen((v) => !v)}>Add task and project</Button>
          {open && (
            <div className="flex w-full flex-col gap-2 rounded-lg border border-border-subtle bg-surface p-3 sm:flex-row sm:items-center">
              <Select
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
                {tasks.filter((t) => t.status !== "done").map((t) => (
                  <option key={t.id} value={t.id}>{t.title}</option>
                ))}
              </Select>
              <Select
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
              <Button size="sm" variant="primary" className="min-h-11 shrink-0 md:min-h-8" disabled={!taskId || !(projectId || selectedTask?.projectId)} onClick={() => onClassify(taskId, projectId || selectedTask!.projectId || "", selectedTask ? projects.find((p) => p.id === selectedTask.projectId)?.billable ?? false : false)}>Apply</Button>
            </div>
          )}
        </>
      )}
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
  activeMascot: string;
  totalLoggedSeconds: number;
  sessionCount: number;
  projectProgressLabel: string;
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
  onAddNote: (text: string) => void;
  onDeleteNote: (id: string) => void;
  onFinished: () => void;
  onContinueLater: () => void;
  onSaveDraft: () => void;
  onDiscard: (e?: React.MouseEvent) => void;
  onContinue: () => void;
  onAdjust: () => void;
}) {
  const [finishNote, setFinishNote] = useState("");

  const isFemale = props.activeMascot === "female";
  const customSheet = useCustomMascotSheet(props.activeMascot);
  const mascotKind = isFemale ? "female" : props.activeMascot === "cat" ? "cat" : "kettle";
  const jumpClass = isFemale ? "animate-pet-jump-female" : "animate-pet-jump-kettle";
  const jumpScale = customSheet ? "scale-[0.55]" : isFemale ? "scale-[0.75]" : "scale-[0.55]";

  if (props.savedDraft) {
    return (
      <div className="flex w-full flex-col items-center gap-4 text-center">
        <h3 className="text-[18px] font-semibold text-text-primary">Saved to drafts</h3>
        <p className="text-[13px] text-text-muted">Confirm it later before it counts in reports. Drafts are removed after 7 days.</p>
        <Button variant="primary" onClick={() => window.location.assign("/drafts")}>Open drafts</Button>
      </div>
    );
  }

  const finishButtons = (
    <>
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <Button variant="primary" className="min-h-11 w-full justify-center sm:min-h-9 sm:w-auto sm:flex-1" onClick={props.onContinueLater}>
          Log time
        </Button>
        <Button variant="secondary" className="min-h-11 w-full justify-center border-border sm:min-h-9 sm:w-auto sm:flex-1" onClick={props.onFinished}>
          <CheckCircle size={16} />Log and mark done
        </Button>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 pt-1">
        <button className="min-h-11 px-1 text-[12px] text-text-muted transition-colors hover:text-text-primary sm:min-h-0" onClick={props.onAdjust}>Adjust time</button>
        <button className="min-h-11 px-1 text-[12px] text-text-muted transition-colors hover:text-text-primary sm:min-h-0" onClick={props.onContinue}>Back to timer</button>
        {props.isDraft && (
          <button className="min-h-11 px-1 text-[12px] text-text-muted transition-colors hover:text-text-primary sm:min-h-0" onClick={props.onSaveDraft}>Save as draft</button>
        )}
        <button className="min-h-11 px-1 text-[12px] text-error/80 transition-colors hover:text-error sm:min-h-0" onClick={props.onDiscard}>Discard</button>
      </div>
    </>
  );

  return (
    <div className="flex w-full flex-col gap-5">
      <div className="relative flex items-center justify-center -mb-6 overflow-visible" aria-hidden>
        <div className="pet-stage pointer-events-none" data-mascot={mascotKind}>
          <PetSprite
            className={`${jumpClass} transform ${jumpScale} origin-bottom`}
            sheet={mascotKind === "cat" ? "/pet/assets/analog-cat.png" : customSheet || (isFemale ? "/pet/assets/sprite-2-v2.clean.webp" : "/pet/assets/spritesheet.orig.webp")}
          />
          <div className="pet-shadow" />
        </div>
      </div>

      <div className="flex flex-col gap-1.5 text-center">
        <h3 className="text-[22px] font-semibold text-text-primary">Log this session?</h3>
        <p className="text-[13px] text-text-muted">
          {props.isDraft
            ? `You worked ${formatDuration(props.elapsed)}. Add a project and task name to log it.`
            : `You worked ${formatDuration(props.elapsed)}${props.task?.title ? ` on ${props.task.title}` : ""}. Logging keeps the task open.`}
        </p>
      </div>

      {!props.isDraft ? (
        <>
          <div className="rounded-lg p-4 text-center" style={{ background: "var(--surface-mid)", border: "1px solid var(--border-subtle)" }}>
            <p className="text-[14px] font-semibold text-text-primary">{props.task?.title ?? "Untitled task"}</p>
            <p className="mt-1 text-[12px] text-text-muted">{props.project?.name ?? "No project"} · {props.billable ? "Billable" : "Non-billable"}</p>
            <p className="mt-1 text-[12px] text-text-faint">Today, {formatWallTime(props.sessionStartedAt)} – {formatWallTime(props.sessionEndedAt)}</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <FinishStat label="This session" value={formatHMS(props.elapsed)} />
            <FinishStat label="Total logged" value={formatDuration(props.totalLoggedSeconds)} />
            <FinishStat label="Sessions" value={`${props.sessionCount}`} />
          </div>
          {props.projectProgressLabel && (
            <p className="-mt-1 text-center text-[12px] text-text-muted">{props.projectProgressLabel}</p>
          )}
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] uppercase tracking-[0.08em] text-text-muted">Project</span>
              <Select
                value={props.draftProjectId}
                onChange={(e) => props.setDraftProjectId(e.target.value)}
                className="w-full"
                size="lg"
              >
                <option value="">Choose project</option>
                {props.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    <ProjectOptionLabel project={p} />
                  </option>
                ))}
              </Select>
            </label>
            <LabelInput label="Task name" value={props.draftTaskTitle} onChange={props.setDraftTaskTitle} placeholder="What did you work on?" />
          </div>
          <div className="flex gap-2">
            <Button variant={props.draftBillable === true ? "primary" : "secondary"} className="flex-1 justify-center" onClick={() => props.setDraftBillable(true)}>Billable</Button>
            <Button variant={props.draftBillable === false ? "primary" : "secondary"} className="flex-1 justify-center" onClick={() => props.setDraftBillable(false)}>Non-billable</Button>
          </div>
          {props.draftErrors.length > 0 && <div className="flex flex-col gap-1 text-[12px] text-error">{props.draftErrors.map((e) => <p key={e}>{e}</p>)}</div>}
        </>
      )}

      {finishButtons}

      <SessionAiNotes session={props.session} />

      {/* Session Notes section */}
      <div className="flex flex-col gap-2 border-t border-border-subtle pt-4">
        <SessionBrowserSites variant="finish" />
        <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-text-muted">Session Notes</h4>
        
        {props.notes.length > 0 && (
          <div className="max-h-[100px] overflow-y-auto flex flex-col gap-1.5 mb-1.5">
            {props.notes.map((note) => (
              <div key={note.id} className="group flex items-center justify-between rounded-xs bg-surface px-2.5 py-1.5 text-[12px] border border-border-subtle">
                <span className="text-text-secondary truncate">{note.text}</span>
                <button
                  type="button"
                  onClick={() => props.onDeleteNote(note.id)}
                  className="text-text-muted opacity-100 transition-opacity hover:text-error md:opacity-0 md:group-hover:opacity-100"
                >
                  <Trash size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
        
        <div className="flex gap-2">
          <Input
            placeholder="Add note..."
            value={finishNote}
            onChange={(e) => setFinishNote(e.target.value)}
            className="h-11 min-w-0 flex-1 text-[13px] md:h-9"
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (finishNote.trim()) {
                  props.onAddNote(finishNote.trim());
                  setFinishNote("");
                }
              }
            }}
          />
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={!finishNote.trim()}
            onClick={() => {
              props.onAddNote(finishNote.trim());
              setFinishNote("");
            }}
          >
            Add
          </Button>
        </div>
      </div>
    </div>
  );
}

function FinishStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg px-3 py-2.5 text-center" style={{ background: "var(--surface-mid)", border: "1px solid var(--border-subtle)" }}>
      <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-text-faint">{label}</p>
      <p className="mt-1 truncate font-mono text-[14px] font-semibold tabular-nums text-text-primary">{value}</p>
    </div>
  );
}

function SessionNotesPanel({ open, notes, noteInput, noteWarning, onChangeNote, onClose, onSubmit, onEdit, onDelete }: { open: boolean; notes: { id: string; timestamp: number; text: string }[]; noteInput: string; noteWarning: string; onChangeNote: (v: string) => void; onClose: () => void; onSubmit: () => void; onEdit: (id: string, text: string) => void; onDelete: (id: string) => void }) {
  return (
    <Modal open={open} onClose={onClose} variant="sheet" ariaLabel="Session notes" className="flex max-w-[340px] flex-col gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div><h3 className="text-[16px] font-semibold text-text-primary">Session notes</h3><p className="text-[12px] text-text-muted">Notes are timestamped while your timer is running.</p></div>
        <button onClick={onClose} aria-label="Close notes" className="text-text-muted hover:text-text-primary"><X size={16} /></button>
      </div>
      {noteWarning && <p className="rounded-md px-3 py-2 text-[12px] text-text-muted" style={{ background: "var(--surface-mid)", border: "1px solid var(--border-subtle)" }}>{noteWarning}</p>}
      <div className="flex flex-wrap gap-2">{["Blocker", "Decision", "Follow-up", "Client feedback"].map((chip) => <button key={chip} className="rounded-full px-2.5 py-1 text-[11px] text-text-muted" style={{ background: "var(--surface-mid)" }} onClick={() => onChangeNote(noteInput ? `${chip}: ${noteInput}` : `${chip}: `)}>{chip}</button>)}</div>
      <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); onSubmit(); }}>
        <Textarea placeholder="Add a note..." value={noteInput} onChange={(e) => onChangeNote(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onSubmit(); }} />
        <Button size="sm" variant="primary" disabled={!noteInput.trim()}>Save note</Button>
      </form>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto">
        {notes.length === 0 ? <p className="text-[12px] text-text-faint">No notes yet.</p> : notes.map((note) => (
          <NoteRow key={note.id} note={note} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </div>
    </Modal>
  );
}

/**
 * One session note. Edits inline instead of in the browser's prompt(), which
 * was unstyled and froze the page while open.
 */
function NoteRow({
  note,
  onEdit,
  onDelete,
}: {
  note: { id: string; timestamp: number; text: string };
  onEdit: (id: string, text: string) => void;
  onDelete: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.text);

  const save = () => {
    if (draft.trim()) onEdit(note.id, draft);
    setEditing(false);
  };

  if (editing) {
    return (
      <form
        className="flex flex-col gap-2 rounded-lg p-3"
        style={{ background: "var(--surface-mid)", border: "1px solid var(--border)" }}
        onSubmit={(e) => { e.preventDefault(); save(); }}
      >
        <Textarea
          autoFocus
          aria-label="Edit note"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") { e.stopPropagation(); setDraft(note.text); setEditing(false); }
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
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
        <p className="text-[12px] text-text-primary"><span className="font-mono text-text-faint">{formatHMS(note.timestamp)}</span> — {note.text}</p>
        <div className="flex gap-1 opacity-100 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
          <button className="rounded-xs text-text-muted hover:text-text-primary focus-ring" onClick={() => { setDraft(note.text); setEditing(true); }} aria-label="Edit note"><PencilSimple size={13} /></button>
          <button className="rounded-xs text-text-muted hover:text-error focus-ring" onClick={() => onDelete(note.id)} aria-label="Delete note"><Trash size={13} /></button>
        </div>
      </div>
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-xs border border-border-subtle bg-surface-mid px-1.5 py-0.5 font-mono text-[11px] text-text-faint">
      {children}
    </kbd>
  );
}

function PropertyRow({
  label,
  children,
  stack = false,
}: {
  label: string;
  children: React.ReactNode;
  stack?: boolean;
}) {
  return (
    <div className={cn("flex min-h-11 gap-3 border-b border-border-subtle px-4 py-2 last:border-b-0", stack ? "flex-col sm:flex-row sm:items-center" : "items-center justify-between")}>
      <span className="shrink-0 text-[13px] text-text-muted">{label}</span>
      <div className={cn("min-w-0", stack ? "w-full sm:flex-1" : "flex justify-end")}>{children}</div>
    </div>
  );
}

function DurationPicker({ estimateMin, onChange }: { estimateMin: string; onChange: (value: string) => void }) {
  const presets = [15, 25, 30, 45, 60, 90];
  const open = !estimateMin || Number(estimateMin) <= 0;
  const chip = (selected: boolean) =>
    cn(
      "h-11 rounded-control px-2.5 text-[12px] font-medium transition-colors duration-fast md:h-8",
      selected
        ? "bg-accent-dim text-accent-hover"
        : "bg-transparent text-text-muted hover:bg-surface-raised hover:text-text-primary"
    );
  return (
    <div className="flex flex-wrap items-center gap-1">
      <button type="button" onClick={() => onChange("")} className={chip(open)} aria-pressed={open}>
        Open
      </button>
      {presets.map((m) => {
        const selected = estimateMin === String(m);
        return (
          <button
            key={m}
            type="button"
            onClick={() => onChange(selected ? "" : String(m))}
            className={chip(selected)}
            aria-pressed={selected}
          >
            {m}m
          </button>
        );
      })}
      <Input
        className="h-11 w-16 rounded-control px-2 text-center text-[12px] md:h-8"
        type="number"
        min="1"
        max="480"
        placeholder="Min"
        aria-label="Custom minutes"
        value={presets.includes(Number(estimateMin)) ? "" : estimateMin}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function BillableSwitch({
  checked,
  onChange,
  hideLabel = false,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  hideLabel?: boolean;
}) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 md:min-h-8">
      {!hideLabel && (
        <label htmlFor="timer-billable" className="text-[13px] text-text-primary">
          Billable
        </label>
      )}
      <Switch id="timer-billable" checked={checked} onChange={onChange} label={hideLabel ? "Billable" : undefined} />
    </div>
  );
}

function QuickPick({
  tasks,
  projects,
  query,
  onQuery,
  selectedTaskId,
  estimateMin,
  billable,
  onSelect,
  onStart,
  onEstimate,
  onBillableChange,
  onClear,
  onCreate,
  emptyLabel,
}: {
  tasks: Task[];
  projects: Project[];
  query: string;
  onQuery: (value: string) => void;
  selectedTaskId: string;
  estimateMin: string;
  billable: boolean;
  onSelect: (task: Task) => void;
  onStart: (task: Task) => void;
  onEstimate: (value: string) => void;
  onBillableChange: (value: boolean) => void;
  onClear: () => void;
  onCreate: () => void;
  emptyLabel: string;
}) {
  const doing = tasks.filter((task) => task.status === "doing");
  const todo = tasks.filter((task) => task.status !== "doing");
  const groups = [
    { label: "In progress", items: doing },
    { label: "Todo", items: todo },
  ].filter((group) => group.items.length > 0);

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[13px] font-medium text-text-muted">Tasks</h2>
        <button type="button" onClick={onCreate} className="inline-flex min-h-11 items-center gap-1 text-[13px] font-medium text-text-muted transition-colors duration-fast hover:text-text-primary sm:min-h-8">
          <Plus size={13} />
          New task
        </button>
      </div>
      <label className="relative block">
        <MagnifyingGlass size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-faint" />
        <Input
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search tasks or projects"
          aria-label="Search tasks or projects"
          className="h-11 pl-9 text-[13px] md:h-9"
        />
      </label>
      <div className="flex max-h-[480px] flex-col overflow-y-auto rounded-lg border border-border-subtle bg-surface">
        {tasks.length === 0 && <p className="px-4 py-4 text-[13px] text-text-muted">{emptyLabel}</p>}
        {groups.map((group) => (
          <div key={group.label}>
            <div className="sticky top-0 z-10 flex h-8 items-center bg-surface px-4 text-[12px] font-medium text-text-faint">
              {group.label}
              <span className="ml-1.5 tabular-nums">{group.items.length}</span>
            </div>
            {group.items.map((t) => {
              const proj = projects.find((p) => p.id === t.projectId);
              const selected = t.id === selectedTaskId;
              return (
                <div
                  key={t.id}
                  className={cn("group border-t border-border-subtle transition-colors duration-fast", selected ? "bg-surface-raised" : "hover:bg-surface-raised")}
                  style={selected ? { boxShadow: "inset 2px 0 0 var(--accent)" } : undefined}
                >
                  <div className="flex min-h-11 items-center gap-2 px-3 sm:px-4">
                    <button
                      type="button"
                      onClick={() => (selected ? onClear() : onSelect(t))}
                      aria-pressed={selected}
                      className="flex min-h-11 min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <UrgencyDot urgency={t.urgency} size={7} />
                      <span className="min-w-0 flex-1 truncate text-[13px] text-text-primary">{t.title}</span>
                      {t.estimateMinutes ? <span className="text-[12px] tabular-nums text-text-faint">{t.estimateMinutes}m</span> : null}
                      <span className="hidden max-w-[140px] truncate text-[12px] text-text-muted md:inline">{proj?.name}</span>
                    </button>
                    {!selected && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="min-h-11 shrink-0 md:min-h-8"
                        onClick={() => onStart(t)}
                      >
                        Start
                      </Button>
                    )}
                  </div>
                  {selected && (
                    <div className="animate-fade-up border-t border-border-subtle">
                      {proj?.name && (
                        <PropertyRow label="Project">
                          <span className="truncate text-[13px] text-text-secondary">{proj.name}</span>
                        </PropertyRow>
                      )}
                      <PropertyRow label="Duration" stack>
                        <DurationPicker estimateMin={estimateMin} onChange={onEstimate} />
                      </PropertyRow>
                      <PropertyRow label="Billable">
                        <BillableSwitch checked={billable} onChange={onBillableChange} hideLabel />
                      </PropertyRow>
                      <div className="flex items-center justify-end gap-3 px-4 py-2.5">
                        <span className="hidden items-center gap-1.5 text-[12px] text-text-faint sm:inline-flex">
                          <Kbd>Enter</Kbd>
                          start
                        </span>
                        <Button type="button" size="sm" variant="primary" className="min-h-11 min-w-[112px] justify-center md:min-h-8" onClick={() => onStart(t)}>
                          <Play size={14} />
                          Start focus
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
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
        className="inline-flex h-11 min-w-[160px] items-center justify-between gap-2 rounded-control border border-border-subtle bg-surface-raised px-3 text-[13px] font-medium text-text-primary transition duration-fast hover:bg-surface-mid active:scale-[0.98] btn-interactive focus-ring md:h-8"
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

function LabelInput({ label, value, onChange, type = "text", suffix, placeholder }: { label: string; value: string; onChange: (v: string) => void; type?: string; suffix?: string; placeholder?: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-[11px] uppercase tracking-[0.08em] text-text-muted">{label}</span>
      <div className="flex items-center gap-2">
        <Input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
        {suffix && <span className="text-[12px] text-text-muted">{suffix}</span>}
      </div>
    </label>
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
  const preferences = useApp((s) => s.preferences);
  const activeMascot = resolvePetMascot(useAnalog(), preferences);
  const isFemale = activeMascot === "female";
  const customSheet = useCustomMascotSheet(activeMascot);
  const mascotKind = isFemale ? "female" : activeMascot === "cat" ? "cat" : "kettle";
  const jumpClass = isFemale ? "animate-pet-jump-female" : "animate-pet-jump-kettle";
  const jumpScale = customSheet ? "scale-[0.6]" : isFemale ? "scale-[0.85]" : "scale-[0.6]";

  return (
    <Modal
      open
      onClose={onContinue}
      dismissible={false}
      ariaLabel="Time's up"
      className="flex max-w-[440px] flex-col items-center gap-6 overflow-hidden p-8 text-center"
    >

        <div className="relative flex items-center justify-center -mb-8 mt-2 overflow-visible">
          <div className="pet-stage pointer-events-none" data-mascot={mascotKind}>
            <PetSprite
              className={`${jumpClass} transform ${jumpScale} origin-bottom`}
              sheet={mascotKind === "cat" ? "/pet/assets/analog-cat.png" : customSheet || (isFemale ? "/pet/assets/sprite-2-v2.clean.webp" : "/pet/assets/spritesheet.orig.webp")}
            />
            <div className="pet-shadow" />
          </div>
        </div>

        <div className="flex flex-col gap-1.5 relative z-10">
          <h2 className="text-[24px] font-semibold text-text-primary">Time&apos;s up!</h2>
          <p className="text-[14px] text-text-secondary">
            {taskTitle ? <><span className="font-medium text-text-primary">{taskTitle}</span> · </> : ""}
            {plannedMinutes}m session complete
          </p>
        </div>

        <div className="flex w-full flex-col gap-2.5 mt-2 relative z-10">
          <div className="flex w-full items-center justify-center gap-2">
            {[5, 10, 25].map((minutes) => (
              <button
                key={minutes}
                type="button"
                onClick={() => onExtend(minutes)}
                className="flex items-center gap-1 rounded-full border border-border bg-surface px-3.5 py-1.5 text-[13px] font-medium text-text-secondary transition-colors hover:border-accent hover:text-text-primary"
              >
                <Plus size={12} />{minutes}m
              </button>
            ))}
          </div>
          <Button variant="primary" className="w-full justify-center" onClick={onFinish}>
            <CheckCircle size={15} />Finish session
          </Button>
          <Button variant="secondary" className="w-full justify-center" onClick={onContinue}>
            <Play size={15} />Keep going
          </Button>
        </div>
    </Modal>
  );
}
