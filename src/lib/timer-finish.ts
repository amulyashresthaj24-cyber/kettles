import type { Session, Task } from "./types";

/**
 * Classified hours can still be logged after the task row is gone.
 * Only an unclassified draft needs a task before the hours count.
 */
export function canLogClassifiedTimer(
  session: Pick<Session, "id"> | undefined,
  isDraft: boolean
): boolean {
  return !!session && !isDraft;
}

export function classifiedTimerTaskTitle(task: Pick<Task, "title"> | undefined): string {
  const title = task?.title?.trim();
  return title ? title : "Untitled task";
}
