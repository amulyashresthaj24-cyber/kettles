"use client";

import { useRouter } from "next/navigation";
import { Play, Pause, ArrowUpRight, CheckCircle } from "@/components/ui/icon";
import { useShallow } from "zustand/react/shallow";
import { useApp } from "@/lib/store-supabase";
import { formatHMS } from "@/lib/format";
import { elapsedSecondsFor } from "@/lib/session-timeline";
import { useNow } from "@/lib/use-now";
import { Button } from "./ui/button";
import { ProjectMark } from "./ProjectMark";

export function ActiveSessionBanner() {
  const router = useRouter();
  const { session, task, project, pause, resume, idlePending } = useApp(
    useShallow((s) => {
      const session = s.activeSessionId
        ? s.sessions.find((x) => x.id === s.activeSessionId)
        : undefined;
      return {
        session,
        task: session ? s.tasks.find((t) => t.id === session.taskId) : undefined,
        project: session ? s.projects.find((p) => p.id === session.projectId) : undefined,
        pause: s.pauseSession,
        resume: s.resumeSession,
        idlePending: !!s.pendingIdleRecoverySessionId,
      };
    })
  );

  const now = useNow(1000, session?.state === "running");

  if (!session) return null;

  const elapsed = elapsedSecondsFor(session, now);
  const isDraft = session.isDraft === true || session.state === "draft";
  const isPaused = session.state === "paused" || session.state === "finishing";
  const taskTitle = task?.title ?? "Untitled task";
  const label = isDraft
    ? session.state === "finishing"
      ? "Draft session · Paused for review"
      : "Draft session · Not counted yet"
    : session.state === "finishing"
      ? `${taskTitle} · Paused for review`
      : `${taskTitle} · ${project?.name ?? "No project"} · ${session.billable ? "Billable" : "Internal"}`;

  return (
    <div
      className="flex min-w-0 flex-col gap-1.5 rounded-control border border-border-subtle bg-surface px-3 py-2 text-[13px] sm:flex-row sm:items-center sm:gap-3 sm:px-3 sm:py-1.5"
    >
      <div className="flex min-w-0 items-center gap-2 sm:flex-1 sm:gap-3">
        <span className="relative flex shrink-0" aria-hidden>
          {session.state === "running" && (
            <span className="absolute inline-flex h-full w-full rounded-full bg-success opacity-40 animate-ping" />
          )}
          <span
            className={`relative h-2 w-2 rounded-full ${isPaused ? "bg-text-faint" : "bg-success"}`}
          />
        </span>
        {project && <ProjectMark project={project} size={16} />}
        <span className="min-w-0 flex-1 truncate text-text-primary">
          <span className="text-text-muted">{session.state === "running" ? "● " : session.state === "finishing" ? "" : "Paused · "}</span>
          <strong className="font-semibold">{label}</strong>
        </span>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-0.5 sm:gap-1">
        <span className="mr-1 font-sans text-[13px] tabular-nums text-text-primary">
          {formatHMS(elapsed)}
        </span>
        {session.state !== "finishing" && (
          <Button
            size="icon-xs"
            variant="ghost"
            className="h-11 w-11 sm:h-7 sm:w-7"
            aria-label={session.state === "paused" ? (idlePending ? "Resolve idle time first" : "Resume session") : "Pause session"}
            disabled={session.state === "paused" && idlePending}
            onClick={() => (session.state === "paused" ? resume() : pause())}
          >
            {session.state === "paused"
              ? <Play size={14} weight="regular" aria-hidden />
              : <Pause size={14} weight="regular" aria-hidden />}
          </Button>
        )}
        <Button
          size="icon-xs"
          variant="ghost"
          className="h-11 w-11 sm:h-7 sm:w-7"
          aria-label={idlePending ? "Resolve idle time first" : "Finish session"}
          disabled={idlePending}
          onClick={() => router.push("/timer?finish=1")}
        >
          <CheckCircle size={14} weight="regular" aria-hidden />
        </Button>
        <Button
          size="icon-xs"
          variant="ghost"
          className="h-11 w-11 sm:h-7 sm:w-7"
          aria-label="Open timer"
          onClick={() => router.push("/timer")}
        >
          <ArrowUpRight size={14} weight="regular" aria-hidden />
        </Button>
      </div>
    </div>
  );
}
