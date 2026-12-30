import { toLocalDateString } from "./billed";
import type { Task } from "./types";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A stored due value as a local `YYYY-MM-DD`. Date-only strings stay as
 * written. Instants (legacy epoch values, once the server stops flattening
 * them to a UTC day) land on the viewer's calendar day.
 */
export function normalizeDueDay(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const raw = value.trim();
  if (!raw) return null;
  if (DAY_RE.test(raw)) return raw;
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return null;
  return toLocalDateString(new Date(ms));
}

/** Due dates are calendar days. Noon is only a placement anchor, not a clock time. */
export function taskHasDueDay(task: Pick<Task, "dateRange">): boolean {
  return normalizeDueDay(task.dateRange) != null;
}

export function taskDateTimestamp(task: Task): number {
  const day = normalizeDueDay(task.dateRange);
  if (day) {
    const parsed = new Date(`${day}T12:00:00`).getTime();
    if (!Number.isNaN(parsed)) return parsed;
  }

  if (task.completedAt) return task.completedAt;
  return task.createdAt;
}

export function isTaskOnDay(task: Task, start: number, end: number): boolean {
  const timestamp = taskDateTimestamp(task);
  return timestamp >= start && timestamp < end;
}

/**
 * Dashboard "Completed" is about the day the task was finished, not the day
 * it was due. A task due last week and finished today still belongs there.
 */
export function isTaskCompletedOnDay(task: Task, start: number, end: number): boolean {
  if (task.status !== "done") return false;
  if (task.completedAt) return task.completedAt >= start && task.completedAt < end;
  return isTaskOnDay(task, start, end);
}
