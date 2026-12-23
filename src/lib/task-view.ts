import { toLocalDateString } from "./billed";
import { normalizeDueDay } from "./task-dates";
import type { Project, Task, TaskStatus, Urgency } from "./types";

/**
 * How a set of tasks is laid out: grouping, ordering, and moving a cursor
 * through the result. Pure, so the list, the board and the detail panel agree
 * on what "next" means.
 */

export type TaskLayout = "board" | "list";
export type TaskGrouping = "status" | "priority" | "project" | "due" | "none";
export type TaskOrdering = "priority" | "due" | "created" | "title";

export interface TaskViewOptions {
  layout: TaskLayout;
  /** List only. Board columns are always statuses. */
  grouping: TaskGrouping;
  ordering: TaskOrdering;
  showDone: boolean;
}

export const DEFAULT_TASK_VIEW: TaskViewOptions = {
  layout: "board",
  grouping: "status",
  ordering: "priority",
  showDone: true,
};

export const STATUS_ORDER: readonly TaskStatus[] = ["todo", "doing", "done"];
export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To Do",
  doing: "In Progress",
  done: "Done",
};

export const PRIORITY_ORDER: readonly Urgency[] = ["urgent", "high", "normal", "low"];
export const PRIORITY_LABELS: Record<Urgency, string> = {
  urgent: "Urgent",
  high: "High",
  normal: "Normal",
  low: "Low",
};

export const GROUPING_LABELS: Record<TaskGrouping, string> = {
  status: "Status",
  priority: "Priority",
  project: "Project",
  due: "Due date",
  none: "No grouping",
};

export const ORDERING_LABELS: Record<TaskOrdering, string> = {
  priority: "Priority",
  due: "Due date",
  created: "Newest first",
  title: "Title",
};

function oneOf<T extends string>(value: unknown, allowed: Record<T, string>, fallback: T): T {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(allowed, value)
    ? (value as T)
    : fallback;
}

/** Stored JSON is whatever an older build or a user left there. */
export function parseTaskView(raw: string | null | undefined): TaskViewOptions {
  if (!raw) return DEFAULT_TASK_VIEW;
  try {
    const value = JSON.parse(raw) as Partial<Record<keyof TaskViewOptions, unknown>> | null;
    if (!value || typeof value !== "object") return DEFAULT_TASK_VIEW;
    return {
      layout: value.layout === "list" ? "list" : "board",
      grouping: oneOf(value.grouping, GROUPING_LABELS, DEFAULT_TASK_VIEW.grouping),
      ordering: oneOf(value.ordering, ORDERING_LABELS, DEFAULT_TASK_VIEW.ordering),
      showDone: value.showDone !== false,
    };
  } catch {
    return DEFAULT_TASK_VIEW;
  }
}

/** `YYYY-MM-DD`, or null. Old rows can hold an object or free text here. */
export function dueDay(task: Pick<Task, "dateRange">): string | null {
  return normalizeDueDay(task.dateRange);
}

export function addDays(base: Date, days: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
}

export interface DueLabel {
  label: string;
  tone: "overdue" | "today" | "later";
}

/**
 * Open work whose due day falls before `before`. A task with no due day is
 * not overdue, and a finished task is not overdue either. The calendar list
 * used to treat any task placed before the window as overdue, including
 * undated tasks parked on the day they were created.
 */
export function isOverdueBefore(task: Pick<Task, "dateRange" | "status">, before: Date): boolean {
  if (task.status === "done") return false;
  const day = dueDay(task);
  if (!day) return false;
  return day < toLocalDateString(before);
}

export function describeDue(task: Pick<Task, "dateRange" | "status">, now = new Date()): DueLabel | null {
  const day = dueDay(task);
  if (!day) return null;
  const today = toLocalDateString(now);
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const label =
    day === today
      ? "Today"
      : day === toLocalDateString(addDays(now, 1))
        ? "Tomorrow"
        : day === toLocalDateString(addDays(now, -1))
          ? "Yesterday"
          : date.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              ...(y !== now.getFullYear() ? { year: "numeric" } : {}),
            });
  if (task.status === "done") return { label, tone: "later" };
  return { label, tone: day < today ? "overdue" : day === today ? "today" : "later" };
}

export function sortTasks(tasks: readonly Task[], ordering: TaskOrdering): Task[] {
  const byPriority = (a: Task, b: Task) =>
    PRIORITY_ORDER.indexOf(a.urgency) - PRIORITY_ORDER.indexOf(b.urgency);
  const byDue = (a: Task, b: Task) => (dueDay(a) ?? "9999").localeCompare(dueDay(b) ?? "9999");
  const compare: Record<TaskOrdering, (a: Task, b: Task) => number> = {
    priority: byPriority,
    due: (a, b) => byDue(a, b) || byPriority(a, b),
    created: (a, b) => b.createdAt - a.createdAt,
    title: (a, b) => (a.title || "").localeCompare(b.title || ""),
  };
  return [...tasks].sort(compare[ordering]);
}

export interface TaskGroup {
  id: string;
  label: string;
  tasks: Task[];
  status?: TaskStatus;
  urgency?: Urgency;
  projectId?: string | null;
}

export function groupTasks(
  tasks: readonly Task[],
  options: Pick<TaskViewOptions, "grouping" | "ordering" | "showDone">,
  projects: readonly Pick<Project, "id" | "name">[],
  now = new Date()
): TaskGroup[] {
  const visible = sortTasks(
    options.showDone ? tasks : tasks.filter((t) => t.status !== "done"),
    options.ordering
  );
  let groups: TaskGroup[];

  switch (options.grouping) {
    case "none":
      groups = [{ id: "all", label: "All tasks", tasks: visible }];
      break;
    case "priority":
      groups = PRIORITY_ORDER.map((urgency) => ({
        id: urgency,
        label: PRIORITY_LABELS[urgency],
        urgency,
        tasks: visible.filter((t) => t.urgency === urgency),
      }));
      break;
    case "project": {
      const known = new Set(projects.map((p) => p.id));
      groups = [
        ...projects.map((p) => ({
          id: p.id,
          label: p.name,
          projectId: p.id,
          tasks: visible.filter((t) => t.projectId === p.id),
        })),
        {
          id: "no-project",
          label: "No project",
          projectId: null,
          tasks: visible.filter((t) => !t.projectId || !known.has(t.projectId)),
        },
      ];
      break;
    }
    case "due": {
      const bucket = (t: Task) => describeDue({ dateRange: t.dateRange, status: "todo" }, now)?.tone ?? "none";
      groups = (
        [
          ["overdue", "Overdue"],
          ["today", "Today"],
          ["later", "Upcoming"],
          ["none", "No due date"],
        ] as const
      ).map(([id, label]) => ({ id, label, tasks: visible.filter((t) => bucket(t) === id) }));
      break;
    }
    default:
      groups = STATUS_ORDER.map((status) => ({
        id: status,
        label: STATUS_LABELS[status],
        status,
        tasks: visible.filter((t) => t.status === status),
      }));
  }
  return groups.filter((group) => group.tasks.length > 0);
}

export type FocusDirection = "up" | "down" | "left" | "right";

/**
 * Next id from `current`. `columns` is one entry for a list and one per column
 * for a board. Stops at the edges; sideways moves skip empty columns and keep
 * the row where they can.
 */
export function moveFocus(
  columns: readonly (readonly string[])[],
  current: string | null,
  direction: FocusDirection
): string | null {
  const first = columns.find((column) => column.length > 0)?.[0] ?? null;
  if (!current) return first;
  const col = columns.findIndex((column) => column.includes(current));
  if (col === -1) return first;
  const row = columns[col].indexOf(current);

  if (direction === "up") return columns[col][Math.max(0, row - 1)];
  if (direction === "down") return columns[col][Math.min(columns[col].length - 1, row + 1)];

  const step = direction === "left" ? -1 : 1;
  for (let next = col + step; next >= 0 && next < columns.length; next += step) {
    const target = columns[next];
    if (target.length > 0) return target[Math.min(row, target.length - 1)];
  }
  return current;
}

/** Every id between two rows, inclusive, in display order. */
export function rangeBetween(order: readonly string[], from: string | null, to: string): string[] {
  const end = order.indexOf(to);
  if (end === -1) return [];
  const start = from ? order.indexOf(from) : -1;
  if (start === -1) return [to];
  return order.slice(Math.min(start, end), Math.max(start, end) + 1);
}
