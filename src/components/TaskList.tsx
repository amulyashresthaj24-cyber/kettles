"use client";

import { memo, useEffect, useMemo, useState } from "react";
import { AnalogSpot } from "@/components/AnalogSpot";
import { CaretDown, DotsThreeOutline, Play, Plus } from "@/components/ui/icon";
import type { Client, Project, Task, TaskStatus } from "@/lib/types";
import { useApp } from "@/lib/store-supabase";
import { indexById } from "@/lib/collections";
import { isOverlayOpen } from "@/lib/key-events";
import { TASK_COMPLETE_MS, useTaskUi } from "@/lib/task-ui";
import {
  DEFAULT_TASK_VIEW,
  groupTasks,
  type TaskGroup,
  type TaskGrouping,
  type TaskOrdering,
} from "@/lib/task-view";
import { useTaskActions, type TaskActions } from "@/lib/use-task-actions";
import { useTaskKeys } from "@/lib/use-task-keys";
import { useTaskRow } from "@/lib/use-task-row";
import { cn } from "@/lib/utils";
import { ClientBadge } from "./ClientBadge";
import { ProjectMark } from "./ProjectMark";
import { ProjectTag } from "./ProjectTag";
import { CheckMark, DueTag, PriorityIcon, StatusIcon } from "./TaskGlyphs";
import { panelClass } from "./ui/system";

export function TaskList({
  tasks,
  onAddTask,
  grouping = DEFAULT_TASK_VIEW.grouping,
  ordering = DEFAULT_TASK_VIEW.ordering,
  showDone = true,
}: {
  tasks: Task[];
  onAddTask: (status: TaskStatus) => void;
  grouping?: TaskGrouping;
  ordering?: TaskOrdering;
  showDone?: boolean;
}) {
  const projects = useApp((s) => s.projects);
  const clients = useApp((s) => s.clients);
  const actions = useTaskActions();
  const projectById = useMemo(() => indexById(projects), [projects]);
  const clientById = useMemo(() => indexById(clients), [clients]);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const groups = useMemo(
    () => groupTasks(tasks, { grouping, ordering, showDone }, projects),
    [tasks, grouping, ordering, showDone, projects]
  );
  // Collapsed rows are off screen, so the cursor and Select all skip them.
  const columns = useMemo(
    () => [groups.filter((g) => !collapsed[g.id]).flatMap((g) => g.tasks.map((t) => t.id))],
    [groups, collapsed]
  );
  useTaskKeys(columns);

  if (groups.length === 0) return <NoTasks onAddTask={onAddTask} />;

  return (
    <div
      className={panelClass({ padding: "none", className: "overflow-clip" })}
      onMouseLeave={() => {
        // A panel opening under the pointer also counts as leaving.
        if (isOverlayOpen()) return;
        const active = document.activeElement;
        if (!active?.matches("[data-task-row]")) useTaskUi.getState().focus(null);
      }}
    >
      {groups.map((group) => {
        const closed = !!collapsed[group.id];
        return (
          <section key={group.id} aria-label={`${group.label}, ${group.tasks.length}`}>
            {grouping !== "none" && (
              <div className="sticky top-[calc(var(--content-padding-y)*-1)] z-10 flex h-8 items-center gap-1 border-b border-border-subtle bg-surface px-2">
                <button
                  type="button"
                  aria-expanded={!closed}
                  onClick={() => setCollapsed((c) => ({ ...c, [group.id]: !closed }))}
                  className="flex h-7 min-w-0 items-center gap-2 rounded-control px-1.5 text-[13px] font-medium text-text-primary hover:bg-surface-mid focus-ring-inset"
                >
                  <CaretDown
                    size={11}
                    className={cn("shrink-0 text-text-faint", closed && "-rotate-90")}
                    aria-hidden
                  />
                  <GroupIcon group={group} project={group.projectId ? projectById.get(group.projectId) : undefined} />
                  <span className="truncate">{group.label}</span>
                  <span className="font-normal tabular-nums text-text-faint">{group.tasks.length}</span>
                </button>
                {group.status && (
                  <button
                    type="button"
                    onClick={() => onAddTask(group.status!)}
                    aria-label={`Add a task to ${group.label}`}
                    className="ml-auto flex h-7 w-7 items-center justify-center rounded-control text-text-faint hover:bg-surface-mid hover:text-text-primary focus-ring-inset"
                  >
                    <Plus size={14} aria-hidden />
                  </button>
                )}
              </div>
            )}
            {!closed &&
              group.tasks.map((task) => {
                const project = task.projectId ? projectById.get(task.projectId) : undefined;
                return (
                  <TaskRow
                    key={task.id}
                    task={task}
                    project={project}
                    client={project?.clientId ? clientById.get(project.clientId) : undefined}
                    actions={actions}
                  />
                );
              })}
          </section>
        );
      })}
    </div>
  );
}

export function NoTasks({ onAddTask }: { onAddTask: (status: TaskStatus) => void }) {
  return (
    <div
      className={panelClass({
        padding: "2xl",
        className: "flex min-h-[40vh] flex-col items-center justify-center gap-md text-center",
      })}
    >
      <AnalogSpot kind="tasks" />
      <p className="text-[15px] text-text-secondary">No tasks match this view.</p>
      <button
        type="button"
        onClick={() => onAddTask("todo")}
        className="rounded-control px-2 py-1 text-[13px] font-medium text-accent hover:text-accent-hover focus-ring"
      >
        Add a task
      </button>
    </div>
  );
}

function GroupIcon({ group, project }: { group: TaskGroup; project?: Project }) {
  if (group.status) return <StatusIcon status={group.status} size={14} />;
  if (group.urgency) return <PriorityIcon urgency={group.urgency} size={14} />;
  if (project) return <ProjectMark project={project} size={16} />;
  return null;
}

/**
 * Check a task off, or reopen it. The mark changes at once; the row leaves a
 * beat later so the click is seen to land.
 */
export function useToggleDone(task: Task, actions: TaskActions) {
  const [pending, setPending] = useState<TaskStatus | null>(null);
  useEffect(() => {
    if (!pending) return;
    const id = window.setTimeout(() => {
      void actions.setStatus([task.id], pending).finally(() => setPending(null));
    }, TASK_COMPLETE_MS);
    return () => window.clearTimeout(id);
  }, [pending, actions, task.id]);
  return {
    status: pending ?? task.status,
    leaving: pending !== null,
    toggle: () => setPending((p) => p ?? (task.status === "done" ? "todo" : "done")),
  };
}

const TaskRow = memo(function TaskRow({
  task,
  project,
  client,
  actions,
}: {
  task: Task;
  project?: Project;
  client?: Client;
  actions: TaskActions;
}) {
  const { focused, selected, selecting, openMenuAt, rowProps } = useTaskRow(task.id);
  const { status, leaving, toggle } = useToggleDone(task, actions);
  const done = status === "done";

  return (
    <div
      {...rowProps}
      role="group"
      aria-label={`${task.title}. ${selected ? "Selected. " : ""}Press Enter to open.`}
      className={cn(
        "group flex min-h-9 cursor-default select-none items-center gap-1 border-b border-border-subtle pl-2 pr-3 outline-none last:border-b-0 max-md:min-h-[56px]",
        "focus-visible:shadow-[inset_2px_0_0_var(--accent)]",
        selected ? "bg-accent-dim" : focused && "bg-surface-mid",
        leaving && "task-row-completing"
      )}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        aria-label={`Select ${task.title}`}
        tabIndex={-1}
        onClick={(e) => {
          e.stopPropagation();
          if (e.shiftKey) useTaskUi.getState().extendTo(task.id);
          else useTaskUi.getState().toggleSelected(task.id);
        }}
        className={cn(
          "flex h-7 w-6 shrink-0 items-center justify-center max-md:hidden",
          selected || selecting || focused ? "opacity-100" : "opacity-0"
        )}
      >
        <span
          className={cn(
            "flex h-3.5 w-3.5 items-center justify-center rounded-xs border",
            selected ? "border-accent bg-accent text-[var(--on-accent)]" : "border-border hover:border-text-muted"
          )}
        >
          {selected && <CheckMark size={10} />}
        </span>
      </button>

      <RowPicker page="priority" id={task.id} label={`Priority: ${task.urgency}. Change priority`}>
        <PriorityIcon urgency={task.urgency} size={15} />
      </RowPicker>

      <button
        type="button"
        tabIndex={-1}
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
        disabled={leaving}
        aria-label={done ? `Reopen ${task.title}` : `Mark ${task.title} done`}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-control hover:bg-surface-mid max-md:h-11 max-md:w-9"
      >
        <StatusIcon status={status} />
      </button>

      <div className="flex min-w-0 flex-1 flex-col md:flex-row md:items-center md:gap-3">
        <span
          className={cn(
            "min-w-0 truncate text-[14px] font-medium md:flex-1",
            done ? "text-text-muted line-through" : "text-text-primary"
          )}
        >
          {task.title || "Untitled task"}
        </span>
        <span className="flex min-w-0 items-center gap-2 md:shrink-0 md:gap-3">
          {client && (
            <span className="hidden lg:inline-flex">
              <ClientBadge client={client} />
            </span>
          )}
          {project && <ProjectTag project={project} />}
          {/* Fixed width, so the columns line up when a row has no date. */}
          <span className="flex shrink-0 md:w-[76px]">
            <DueTag task={task} />
          </span>
          <span className="shrink-0 text-right text-[12px] tabular-nums text-text-muted md:w-10">
            {task.estimateMinutes ? `${task.estimateMinutes}m` : ""}
          </span>
        </span>
      </div>

      <div className="flex shrink-0 items-center">
        <button
          type="button"
          tabIndex={-1}
          disabled={done}
          onClick={(e) => {
            e.stopPropagation();
            void actions.startTimer(task.id);
          }}
          aria-label={`Start timer for ${task.title}`}
          className={cn(
            "flex h-7 items-center gap-1 rounded-control px-2 text-[12px] font-medium text-text-secondary hover:bg-surface-raised hover:text-text-primary disabled:invisible max-md:h-11 max-md:w-9 max-md:justify-center max-md:px-0",
            !focused && "md:opacity-0"
          )}
        >
          <Play size={13} aria-hidden />
          <span className="max-md:hidden">Start</span>
        </button>
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.stopPropagation();
            const rect = e.currentTarget.getBoundingClientRect();
            openMenuAt({ x: rect.right - 220, y: rect.bottom });
          }}
          aria-label={`Actions for ${task.title}`}
          className={cn(
            "flex h-7 w-7 items-center justify-center rounded-control text-text-muted hover:bg-surface-raised hover:text-text-primary max-md:h-11 max-md:w-9",
            !focused && "md:opacity-0"
          )}
        >
          <DotsThreeOutline size={14} aria-hidden />
        </button>
      </div>
    </div>
  );
});

/** Property icon that opens its own picker. */
export function RowPicker({
  id,
  page,
  label,
  children,
}: {
  id: string;
  page: "status" | "priority";
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={label}
      aria-haspopup="menu"
      onClick={(e) => {
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        useTaskUi.getState().openMenu({ ids: [id], page, point: { x: rect.left, y: rect.bottom } });
      }}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-control hover:bg-surface-mid max-md:h-11 max-md:w-9"
    >
      {children}
    </button>
  );
}
