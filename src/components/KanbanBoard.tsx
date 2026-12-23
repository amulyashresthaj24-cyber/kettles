"use client";

import { useState, useMemo, memo } from "react";
import {
  DndContext,
  DragEndEvent,
  DragOverlay,
  DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  useDroppable,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus } from "@/components/ui/icon";
import type { Client, Project, Task, TaskStatus } from "@/lib/types";
import { useApp } from "@/lib/store-supabase";
import { indexById } from "@/lib/collections";
import { useNotification } from "@/components/ui/notification";
import { TaskCard } from "./TaskCard";
import { StatusIcon } from "./TaskGlyphs";
import { NoTasks } from "./TaskList";
import { useTaskKeys } from "@/lib/use-task-keys";
import { DEFAULT_TASK_VIEW, sortTasks, type TaskOrdering } from "@/lib/task-view";

const COLUMNS: { id: TaskStatus; label: string; glow: string; ring: string; emptyText: string }[] = [
  { id: "todo", label: "To Do", glow: "var(--queued-wash)", ring: "var(--queued-line)", emptyText: "Nothing queued" },
  { id: "doing", label: "In Progress", glow: "var(--doing-wash)", ring: "var(--doing-line)", emptyText: "Nothing in flight" },
  { id: "done", label: "Done", glow: "var(--done-wash)", ring: "var(--done-line)", emptyText: "Nothing completed yet" },
];

const KanbanColumn = memo(function KanbanColumn({
  id,
  label,
  glow,
  ring,
  emptyText,
  tasks,
  onAddTask,
  projectById,
  clientById,
  activeTaskId,
}: (typeof COLUMNS)[number] & {
  tasks: Task[];
  onAddTask: (status: TaskStatus) => void;
  projectById: Map<string, Project>;
  clientById: Map<string, Client>;
  activeTaskId: string | null;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });

  return (
    <section
      ref={setNodeRef}
      id={id}
      aria-label={`${label}, ${tasks.length}`}
      className="flex flex-col gap-1 rounded-xl border p-1.5 transition-colors duration-fast"
      style={{
        background: isOver ? glow : "var(--surface)",
        borderColor: isOver ? ring : "var(--border-subtle)",
      }}
    >
      <div className="flex h-8 items-center gap-2 pl-1.5">
        <StatusIcon status={id} size={14} />
        <h3 className="text-[13px] font-medium text-text-primary">{label}</h3>
        <span className="text-[13px] tabular-nums text-text-faint">{tasks.length}</span>
        <button
          type="button"
          onClick={() => onAddTask(id)}
          aria-label={`Add a task to ${label}`}
          className="ml-auto flex h-7 w-7 items-center justify-center rounded-control text-text-faint hover:bg-surface-mid hover:text-text-primary focus-ring max-md:h-11 max-md:w-11"
        >
          <Plus size={14} aria-hidden />
        </button>
      </div>

      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex min-h-[72px] flex-col gap-1.5">
          {tasks.length === 0 ? (
            <button
              type="button"
              onClick={() => onAddTask(id)}
              className="flex min-h-[72px] items-center justify-center rounded-md border border-dashed border-border-subtle text-[12px] text-text-faint transition-colors duration-fast hover:border-border hover:text-text-secondary focus-ring"
            >
              {emptyText}
            </button>
          ) : (
            tasks.map((task) => (
              <SortableTaskCard
                key={task.id}
                task={task}
                projectById={projectById}
                clientById={clientById}
                activeTaskId={activeTaskId}
              />
            ))
          )}
        </div>
      </SortableContext>
    </section>
  );
});

function cardLookups(
  task: Task,
  projectById: Map<string, Project>,
  clientById: Map<string, Client>,
  activeTaskId: string | null
) {
  const project = task.projectId ? projectById.get(task.projectId) : undefined;
  const client = project?.clientId ? clientById.get(project.clientId) : undefined;
  return { project, client, isActive: activeTaskId === task.id };
}

function SortableTaskCard({
  task,
  projectById,
  clientById,
  activeTaskId,
}: {
  task: Task;
  projectById: Map<string, Project>;
  clientById: Map<string, Client>;
  activeTaskId: string | null;
}) {
  // `attributes` is left off on purpose: it adds a second tab stop and a
  // "button" role around a card that already has both, and dragging here is
  // pointer only. The keyboard moves cards with S.
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        style={style}
        className="min-h-[76px] rounded-xl border border-dashed border-border bg-surface-mid"
      />
    );
  }
  return (
    <div ref={setNodeRef} style={style} {...listeners}>
      <TaskCard task={task} {...cardLookups(task, projectById, clientById, activeTaskId)} />
    </div>
  );
}

export function KanbanBoard({
  tasks,
  onAddTask,
  ordering = DEFAULT_TASK_VIEW.ordering,
}: {
  tasks: Task[];
  onAddTask: (status: TaskStatus) => void;
  ordering?: TaskOrdering;
}) {
  const setTaskStatus = useApp((s) => s.setTaskStatus);
  const projects = useApp((s) => s.projects);
  const clients = useApp((s) => s.clients);
  const liveTaskId = useApp((s) => {
    if (!s.activeSessionId) return null;
    return s.sessions.find((session) => session.id === s.activeSessionId)?.taskId ?? null;
  });
  const projectById = useMemo(() => indexById(projects), [projects]);
  const clientById = useMemo(() => indexById(clients), [clients]);
  const { notify } = useNotification();
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } })
  );

  const activeTask = useMemo(
    () => (activeTaskId ? tasks.find((t) => t.id === activeTaskId) : null),
    [activeTaskId, tasks]
  );

  const grouped = useMemo(
    () =>
      COLUMNS.map((col) => ({
        ...col,
        tasks: sortTasks(
          tasks.filter((t) => t.status === col.id && !t.archived && !t.deletedAt),
          ordering
        ),
      })),
    [tasks, ordering]
  );
  const columns = useMemo(() => grouped.map((col) => col.tasks.map((t) => t.id)), [grouped]);
  useTaskKeys(columns);

  const handleDragStart = (e: DragStartEvent) => {
    setActiveTaskId(e.active.id as string);
  };

  const handleDragCancel = () => {
    setActiveTaskId(null);
  };

  const handleDragEnd = async (e: DragEndEvent) => {
    const { active, over } = e;
    setActiveTaskId(null);
    if (!over) return;

    const taskId = active.id as string;
    const overId = over.id as string;
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    const col = COLUMNS.find((c) => c.id === overId);
    const nextStatus = col ? col.id : tasks.find((t) => t.id === overId)?.status;
    if (!nextStatus || task.status === nextStatus) return;

    try {
      await setTaskStatus(taskId, nextStatus);
    } catch {
      notify({
        tone: "error",
        title: "Couldn't move task",
        description: `"${task.title}" stayed in ${COLUMNS.find((c) => c.id === task.status)?.label ?? task.status}.`,
      });
    }
  };

  if (tasks.length === 0) return <NoTasks onAddTask={onAddTask} />;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-3">
        {grouped.map((col) => (
          <KanbanColumn
            key={col.id}
            {...col}
            onAddTask={onAddTask}
            projectById={projectById}
            clientById={clientById}
            activeTaskId={liveTaskId}
          />
        ))}
      </div>

      <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.16,1,0.3,1)" }}>
        {activeTask ? (
          <TaskCard
            task={activeTask}
            lifted
            {...cardLookups(activeTask, projectById, clientById, liveTaskId)}
          />
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
