"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  CaretDown,
  CaretUp,
  FolderOpen,
  PencilSimple,
  Play,
  Trash,
  X,
} from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Tooltip } from "@/components/ui/tooltip";
import { useNotification } from "@/components/ui/notification";
import { formatDuration } from "@/lib/format";
import { isPlainKey, isTypingTarget } from "@/lib/key-events";
import { elapsedSecondsFor } from "@/lib/session-timeline";
import { liveTimerIsRunning, liveTimerStatusLabel } from "@/lib/live-timer-status";
import { useApp } from "@/lib/store-supabase";
import type { TaskMenuPageId } from "@/lib/task-menu-pages";
import { useTaskUi } from "@/lib/task-ui";
import { PRIORITY_LABELS, STATUS_LABELS, dueDay } from "@/lib/task-view";
import type { Task } from "@/lib/types";
import { useTaskActions } from "@/lib/use-task-actions";
import { cn } from "@/lib/utils";
import { DatePicker } from "./DatePicker";
import { ProjectMark } from "./ProjectMark";
import { TagEditor } from "./TagEditor";
import { PriorityIcon, StatusIcon } from "./TaskGlyphs";

interface TaskDetailSidebarProps {
  taskId: string | null;
  onClose: () => void;
  onEditTask?: (task: Task) => void;
  /** Ids in the order the page shows them. Turns on previous and next. */
  order?: string[];
  onStep?: (id: string) => void;
}

const ICON_BUTTON =
  "flex h-7 w-7 items-center justify-center rounded-control text-text-muted transition-colors duration-fast hover:bg-surface-mid hover:text-text-primary focus-ring disabled:pointer-events-none disabled:opacity-40 max-md:h-11 max-md:w-11";

/**
 * A task, opened over the list it came from. Every property is edited in
 * place, so there is no separate edit mode to enter and leave.
 */
export function TaskDetailSidebar({ taskId, onClose, onEditTask, order = [], onStep }: TaskDetailSidebarProps) {
  const liveTask = useApp((s) => (taskId ? s.tasks.find((t) => t.id === taskId) : undefined));
  const actions = useTaskActions();
  const bodyRef = useRef<HTMLDivElement>(null);

  // While the panel animates out (taskId already null) keep showing the task
  // it was showing, instead of flashing an empty one.
  const lastTask = useRef<Task | undefined>(liveTask);
  if (liveTask) lastTask.current = liveTask;
  const task = taskId ? liveTask : lastTask.current;

  // Deleted or filtered out from under the panel, here or on another device.
  const missing = !!taskId && !liveTask;
  useEffect(() => {
    if (missing) onClose();
  }, [missing, onClose]);

  const index = task ? order.indexOf(task.id) : -1;
  const step = (by: 1 | -1) => {
    const next = index === -1 ? undefined : order[index + by];
    if (next) onStep?.(next);
  };

  const openPicker = (page: TaskMenuPageId) => {
    if (!task) return;
    const row = bodyRef.current?.querySelector(`[data-property="${page}"]`)?.getBoundingClientRect();
    if (!row) return;
    useTaskUi.getState().openMenu({ ids: [task.id], page, point: { x: row.left, y: row.bottom } });
  };

  const start = () => {
    if (!task) return;
    onClose();
    void actions.startTimer(task.id);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (!task || isTypingTarget(event.target) || !isPlainKey(event.nativeEvent)) return;
    const key = event.shiftKey && event.key.length === 1 ? event.key.toUpperCase() : event.key.toLowerCase();
    const commands: Record<string, () => unknown> = {
      j: () => step(1),
      arrowdown: () => step(1),
      k: () => step(-1),
      arrowup: () => step(-1),
      s: () => openPicker("status"),
      p: () => openPicker("priority"),
      P: () => openPicker("project"),
      D: () => openPicker("due"),
      t: () => task.status !== "done" && start(),
      "#": () => {
        onClose();
        void actions.archive([task.id]);
      },
      delete: () => useTaskUi.getState().requestDelete([task.id]),
    };
    if (onEditTask) {
      commands.e = () => {
        onClose();
        onEditTask(task);
      };
    }
    const command = Object.prototype.hasOwnProperty.call(commands, key) ? commands[key] : undefined;
    if (!command) return;
    event.preventDefault();
    event.stopPropagation();
    command();
  };

  return (
    <Modal
      open={Boolean(taskId) && !missing}
      onClose={onClose}
      variant="sheet"
      ariaLabel={task ? `Task: ${task.title}` : "Task"}
      initialFocusRef={bodyRef}
      className="flex max-w-[460px] flex-col overflow-hidden p-0"
    >
      <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
        <div className="flex h-11 shrink-0 items-center gap-0.5 border-b border-border-subtle pl-4 pr-2 max-md:h-14">
          {index !== -1 && order.length > 1 && (
            <>
              <span className="mr-1 text-[12px] tabular-nums text-text-muted">
                {index + 1} of {order.length}
              </span>
              <Tooltip label="Previous" keys={["K"]} side="bottom">
                <button type="button" className={ICON_BUTTON} disabled={index === 0} onClick={() => step(-1)} aria-label="Previous task">
                  <CaretUp size={14} aria-hidden />
                </button>
              </Tooltip>
              <Tooltip label="Next" keys={["J"]} side="bottom">
                <button type="button" className={ICON_BUTTON} disabled={index === order.length - 1} onClick={() => step(1)} aria-label="Next task">
                  <CaretDown size={14} aria-hidden />
                </button>
              </Tooltip>
            </>
          )}
          <span className="flex-1" />
          {task && (
            <>
              {onEditTask && (
                <Tooltip label="Edit in the full form" keys={["E"]} side="bottom">
                  <button
                    type="button"
                    className={ICON_BUTTON}
                    aria-label="Edit in the full form"
                    onClick={() => {
                      onClose();
                      onEditTask(task);
                    }}
                  >
                    <PencilSimple size={14} aria-hidden />
                  </button>
                </Tooltip>
              )}
              <Tooltip label="Archive" keys={["#"]} side="bottom">
                <button
                  type="button"
                  className={ICON_BUTTON}
                  aria-label="Archive task"
                  onClick={() => {
                    onClose();
                    void actions.archive([task.id]);
                  }}
                >
                  <Archive size={14} aria-hidden />
                </button>
              </Tooltip>
              <Tooltip label="Delete" keys={["Delete"]} side="bottom">
                <button
                  type="button"
                  className={cn(ICON_BUTTON, "hover:text-error")}
                  aria-label="Delete task"
                  onClick={() => useTaskUi.getState().requestDelete([task.id])}
                >
                  <Trash size={14} aria-hidden />
                </button>
              </Tooltip>
            </>
          )}
          <button type="button" className={ICON_BUTTON} onClick={onClose} aria-label="Close">
            <X size={14} aria-hidden />
          </button>
        </div>

        <div ref={bodyRef} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto p-4 outline-none">
          {task && <TaskFields key={task.id} task={task} openPicker={openPicker} onStart={start} />}
        </div>
      </div>
    </Modal>
  );
}

function TaskFields({
  task,
  openPicker,
  onStart,
}: {
  task: Task;
  openPicker: (page: TaskMenuPageId) => void;
  onStart: () => void;
}) {
  const project = useApp((s) => s.projects.find((p) => p.id === task.projectId));
  const sessions = useApp((s) => s.sessions);
  const activeSessionId = useApp((s) => s.activeSessionId);
  const updateTask = useApp((s) => s.updateTask);
  const { notify } = useNotification();

  const save = (patch: Partial<Task>) => {
    updateTask(task.id, patch).catch((err) =>
      notify({
        tone: "error",
        title: "Couldn't save the task",
        description: err instanceof Error && err.message ? err.message : `"${task.title}" is unchanged.`,
      })
    );
  };

  const liveSession = activeSessionId
    ? sessions.find((s) => s.id === activeSessionId && s.taskId === task.id)
    : undefined;
  const liveStatus = liveTimerStatusLabel(liveSession);
  const logged = useMemo(() => {
    const own = sessions.filter((s) => s.taskId === task.id && s.isDraft !== true && (s.state ?? "confirmed") === "confirmed" && s.endedAt);
    return { seconds: own.reduce((sum, s) => sum + elapsedSecondsFor(s), 0), count: own.length };
  }, [sessions, task.id]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <GrowingField
          label="Title"
          value={task.title}
          required
          onCommit={(title) => save({ title })}
          className="text-[20px] font-semibold leading-snug tracking-[-0.01em] text-text-primary"
        />
        <GrowingField
          label="Description"
          value={task.description ?? ""}
          multiline
          placeholder="Add a description..."
          onCommit={(description) => save({ description })}
          className="text-[14px] leading-relaxed text-text-secondary"
        />
        <Button size="sm" className="mt-1 self-start" disabled={task.status === "done"} onClick={onStart}>
          <Play size={13} aria-hidden />
          Start timer
        </Button>
      </div>

      <div className="flex flex-col border-t border-border-subtle pt-2">
        <PropertyButton name="status" label="Status" onOpen={openPicker}>
          <StatusIcon status={task.status} size={14} />
          {STATUS_LABELS[task.status]}
        </PropertyButton>
        <PropertyButton name="priority" label="Priority" onOpen={openPicker}>
          <PriorityIcon urgency={task.urgency} size={14} />
          {PRIORITY_LABELS[task.urgency]}
        </PropertyButton>
        <PropertyButton name="project" label="Project" onOpen={openPicker}>
          {project ? (
            <>
              <ProjectMark project={project} size={16} />
              <span className="truncate">{project.name}</span>
            </>
          ) : (
            <span className="flex items-center gap-2 text-text-faint">
              <FolderOpen size={14} aria-hidden />
              No project
            </span>
          )}
        </PropertyButton>
        <Property label="Due date" name="due">
          <DatePicker value={dueDay(task) ?? ""} onChange={(dateRange) => save({ dateRange })} placeholder="Set date" />
        </Property>
        <Property label="Estimate">
          <EstimateField minutes={task.estimateMinutes ?? 0} onCommit={(estimateMinutes) => save({ estimateMinutes })} />
        </Property>
        <Property label="Time logged">
          <span className="flex items-center gap-2 px-2 text-[13px] tabular-nums text-text-primary">
            {logged.count > 0 ? formatDuration(logged.seconds) : <span className="text-text-faint">None yet</span>}
            {liveStatus && (
              <span className={cn("flex items-center gap-1.5 text-[12px]", liveTimerIsRunning(liveSession) ? "text-success" : "text-text-muted")}>
                <span className={cn("h-1.5 w-1.5 rounded-full", liveTimerIsRunning(liveSession) ? "bg-success" : "bg-text-faint")} aria-hidden />
                {liveStatus}
              </span>
            )}
          </span>
        </Property>
        <Property label="Tags" top>
          <div className="px-2 pb-1">
            <TagEditor task={task} />
          </div>
        </Property>
      </div>
    </div>
  );
}

function Property({
  label,
  name,
  top,
  children,
}: {
  label: string;
  name?: TaskMenuPageId;
  top?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div data-property={name} className={cn("flex min-h-8 gap-2", top ? "items-start" : "items-center")}>
      <span className={cn("w-[104px] shrink-0 text-[13px] text-text-muted", top && "pt-1.5")}>{label}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function PropertyButton({
  name,
  label,
  onOpen,
  children,
}: {
  name: TaskMenuPageId;
  label: string;
  onOpen: (page: TaskMenuPageId) => void;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-8 items-center gap-2">
      <span className="w-[104px] shrink-0 text-[13px] text-text-muted">{label}</span>
      <button
        type="button"
        data-property={name}
        aria-haspopup="menu"
        onClick={() => onOpen(name)}
        className="flex h-7 min-w-0 max-w-full items-center gap-2 rounded-control px-2 text-[13px] text-text-primary transition-colors duration-fast hover:bg-surface-mid focus-ring max-md:h-11"
      >
        <span className="sr-only">{label}: </span>
        {children}
      </button>
    </div>
  );
}

/**
 * Text that is edited where it is read. Saves on blur, and when the panel
 * closes or moves to another task with the field still focused.
 */
function GrowingField({
  label,
  value,
  placeholder,
  multiline,
  required,
  onCommit,
  className,
}: {
  label: string;
  value: string;
  placeholder?: string;
  multiline?: boolean;
  required?: boolean;
  onCommit: (value: string) => void;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLTextAreaElement>(null);
  const editing = useRef(false);

  // Take edits from elsewhere, but never over what is being typed.
  useEffect(() => {
    if (!editing.current) setDraft(value);
  }, [value]);

  useLayoutEffect(() => {
    const field = ref.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${field.scrollHeight}px`;
  }, [draft]);

  const commit = () => {
    if (!editing.current) return;
    editing.current = false;
    const next = draft.trim();
    if (required && !next) {
      setDraft(value);
      return;
    }
    if (next !== value) onCommit(next);
  };
  const latestCommit = useRef(commit);
  latestCommit.current = commit;
  useEffect(() => () => latestCommit.current(), []);

  return (
    <textarea
      ref={ref}
      rows={1}
      value={draft}
      aria-label={label}
      placeholder={placeholder}
      onChange={(e) => {
        editing.current = true;
        setDraft(multiline ? e.target.value : e.target.value.replace(/\n/g, " "));
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        const submit = e.key === "Enter" && (!multiline || e.ctrlKey || e.metaKey);
        if (submit && !e.nativeEvent.isComposing) {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === "Escape") {
          // Undo this edit first. A second Escape closes the panel.
          e.stopPropagation();
          editing.current = false;
          setDraft(value);
          e.currentTarget.blur();
        }
      }}
      className={cn(
        "-mx-2 w-[calc(100%+1rem)] resize-none overflow-hidden rounded-control bg-transparent px-2 py-1 outline-none transition-colors duration-fast placeholder:text-text-faint hover:bg-surface-mid focus:bg-surface-mid",
        className
      )}
    />
  );
}

function EstimateField({ minutes, onCommit }: { minutes: number; onCommit: (minutes: number) => void }) {
  const [draft, setDraft] = useState(minutes ? String(minutes) : "");
  useEffect(() => setDraft(minutes ? String(minutes) : ""), [minutes]);
  const commit = () => {
    const next = Math.max(0, Math.round(Number(draft) || 0));
    setDraft(next ? String(next) : "");
    if (next !== minutes) onCommit(next);
  };
  return (
    <label className="flex h-7 w-fit items-center gap-1.5 rounded-control px-2 text-[13px] text-text-muted transition-colors duration-fast focus-within:bg-surface-mid hover:bg-surface-mid max-md:h-11">
      <input
        type="number"
        min={0}
        inputMode="numeric"
        value={draft}
        placeholder="0"
        aria-label="Estimate in minutes"
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="w-10 bg-transparent tabular-nums text-text-primary outline-none placeholder:text-text-faint"
      />
      min
    </label>
  );
}
