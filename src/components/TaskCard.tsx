"use client";

import { DotsThreeOutline, Play, Spinner } from "@/components/ui/icon";
import type { Task } from "@/lib/types";
import { useApp } from "@/lib/store-supabase";
import { useTaskActions } from "@/lib/use-task-actions";
import { useTaskRow } from "@/lib/use-task-row";
import { cn } from "@/lib/utils";
import { ClientBadge } from "./ClientBadge";
import { ProjectTag } from "./ProjectTag";
import { DueTag, PriorityIcon, StatusIcon } from "./TaskGlyphs";
import { RowPicker, useToggleDone } from "./TaskList";

export function TaskCard({ task, lifted = false }: { task: Task; /** The copy under the pointer while dragging. */ lifted?: boolean }) {
  const project = useApp((s) => s.projects.find((p) => p.id === task.projectId));
  const client = useApp((s) =>
    project?.clientId ? s.clients.find((c) => c.id === project.clientId) : undefined
  );
  const isActive = useApp(
    (s) => !!s.activeSessionId && s.sessions.find((x) => x.id === s.activeSessionId)?.taskId === task.id
  );
  const actions = useTaskActions();
  const { focused, selected, openMenuAt, rowProps } = useTaskRow(task.id);
  const { status, leaving, toggle } = useToggleDone(task, actions);
  const done = status === "done";

  return (
    <div
      {...(lifted ? {} : rowProps)}
      role="group"
      aria-label={`${task.title}. ${selected ? "Selected. " : ""}Press Enter to open.`}
      className={cn(
        "group flex cursor-default select-none flex-col gap-1 rounded-xl border bg-surface-raised p-2.5 outline-none",
        "transition-[border-color,background-color] duration-fast ease-out-soft",
        "focus-visible:ring-2 focus-visible:ring-accent/40",
        selected
          ? "border-accent bg-accent-dim"
          : isActive
            ? "border-accent/40"
            : focused
              ? "border-border bg-surface-mid"
              : "border-border-subtle",
        lifted && "border-border shadow-elevation-3",
        leaving && "task-row-completing"
      )}
    >
      <div className="flex items-start gap-1.5">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            toggle();
          }}
          disabled={leaving}
          aria-label={done ? `Reopen ${task.title}` : `Mark ${task.title} done`}
          className="-ml-1 -mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-control hover:bg-surface-mid max-md:h-9 max-md:w-9"
        >
          <StatusIcon status={status} size={15} />
        </button>
        <p
          className={cn(
            "line-clamp-3 min-w-0 flex-1 break-words text-[13px] font-medium leading-snug tracking-[-0.01em] max-md:pt-1.5",
            done ? "text-text-muted line-through" : "text-text-primary"
          )}
        >
          {task.title || "Untitled task"}
        </p>
        {isActive && (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-accent-dim px-2 py-0.5 text-[11px] font-semibold text-accent">
            <Spinner size={9} className="animate-spin" aria-hidden />
            Live
          </span>
        )}
      </div>

      <div className="flex min-h-7 items-center gap-1.5">
        <RowPicker page="priority" id={task.id} label={`Priority: ${task.urgency}. Change priority`}>
          <PriorityIcon urgency={task.urgency} size={14} />
        </RowPicker>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 overflow-hidden">
          {project && <ProjectTag project={project} />}
          <ClientBadge client={client} />
          <DueTag task={task} />
          {task.estimateMinutes ? (
            <span className="text-[12px] tabular-nums text-text-muted">{task.estimateMinutes}m</span>
          ) : null}
        </div>
        <div className={cn("flex shrink-0 items-center", !focused && "md:opacity-0")}>
          {!done && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.stopPropagation();
                void actions.startTimer(task.id);
              }}
              aria-label={`Start timer for ${task.title}`}
              title="Start timer (T)"
              className="flex h-7 w-7 items-center justify-center rounded-control text-text-muted hover:bg-surface-raised hover:text-text-primary max-md:h-11 max-md:w-11"
            >
              <Play size={13} aria-hidden />
            </button>
          )}
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              openMenuAt({ x: rect.right - 220, y: rect.bottom });
            }}
            aria-label={`Actions for ${task.title}`}
            title="Actions (.)"
            className="flex h-7 w-7 items-center justify-center rounded-control text-text-muted hover:bg-surface-raised hover:text-text-primary max-md:h-11 max-md:w-11"
          >
            <DotsThreeOutline size={14} aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
