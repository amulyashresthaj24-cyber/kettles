"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useNotification } from "@/components/ui/notification";
import { isClosingSession, useApp } from "@/lib/store-supabase";
import { useTaskArchive } from "@/lib/use-task-archive";
import { PRIORITY_LABELS, STATUS_LABELS } from "@/lib/task-view";
import type { Task, TaskStatus, Urgency } from "@/lib/types";
import { indexById } from "@/lib/collections";

const count = (n: number) => `${n} task${n === 1 ? "" : "s"}`;

/**
 * One implementation of every task action, for one row or many. The row, its
 * menu, the keyboard, the selection bar and the command palette all call these,
 * so a failure is always reported the same way.
 */
export function useTaskActions() {
  const router = useRouter();
  const { notify } = useNotification();
  const archiveOne = useTaskArchive();

  return useMemo(() => {
    const find = (ids: string[]): Task[] => {
      const byId = indexById(useApp.getState().tasks);
      return ids.flatMap((id) => byId.get(id) ?? []);
    };

    /** The store rolls a refused write back. This says how many were refused. */
    const each = async (tasks: Task[], apply: (task: Task) => Promise<unknown>, failure: string) => {
      const results = await Promise.allSettled(tasks.map((task) => apply(task)));
      const failed = tasks.filter((_, i) => results[i].status === "rejected");
      if (failed.length > 0) {
        notify({
          tone: "error",
          title: failure,
          description:
            failed.length === 1
              ? `"${failed[0].title}" is unchanged.`
              : `${count(failed.length)} are unchanged.`,
        });
      }
      return tasks.filter((_, i) => results[i].status === "fulfilled");
    };

    const summary = async (ids: string[], saved: Promise<Task[]>, change: string) => {
      const done = await saved;
      // One row shows its own change. Several can be off screen, so say it.
      if (ids.length > 1 && done.length > 0) {
        notify({ tone: "success", title: `${count(done.length)} ${change}` });
      }
    };

    return {
      setStatus: (ids: string[], status: TaskStatus) =>
        summary(
          ids,
          each(
            find(ids).filter((t) => t.status !== status),
            (t) => useApp.getState().setTaskStatus(t.id, status),
            "Couldn't change status"
          ),
          `moved to ${STATUS_LABELS[status]}`
        ),

      setPriority: (ids: string[], urgency: Urgency) =>
        summary(
          ids,
          each(
            find(ids).filter((t) => t.urgency !== urgency),
            (t) => useApp.getState().updateTask(t.id, { urgency }),
            "Couldn't change priority"
          ),
          `set to ${PRIORITY_LABELS[urgency]}`
        ),

      setProject: (ids: string[], projectId: string | null, name: string) =>
        summary(
          ids,
          each(
            find(ids).filter((t) => (t.projectId ?? null) !== projectId),
            (t) => useApp.getState().updateTask(t.id, { projectId }),
            "Couldn't move to project"
          ),
          projectId ? `moved to ${name}` : "removed from their project"
        ),

      /** "" clears the date. `undefined` would drop out of the JSON and change nothing. */
      setDue: (ids: string[], day: string) =>
        summary(
          ids,
          each(find(ids), (t) => useApp.getState().updateTask(t.id, { dateRange: day }), "Couldn't set due date"),
          day ? "rescheduled" : "cleared of a due date"
        ),

      archive: async (ids: string[]) => {
        const tasks = find(ids);
        if (tasks.length === 1) return archiveOne(tasks[0], "archive");
        const done = await each(tasks, (t) => useApp.getState().archiveTask(t.id), "Couldn't archive");
        if (done.length === 0) return;
        notify({
          tone: "success",
          title: `${count(done.length)} archived`,
          action: {
            label: "Undo",
            onClick: () => void each(done, (t) => useApp.getState().restoreTask(t.id), "Undo failed"),
          },
        });
      },

      remove: async (ids: string[]) => {
        await each(find(ids), (t) => useApp.getState().deleteTask(t.id), "Couldn't delete");
      },

      /** A timer already running is shown, never replaced. */
      startTimer: async (id: string) => {
        if (!useApp.getState().initialLoadComplete) await useApp.getState().loadAll();
        const { activeSessionId, startSession } = useApp.getState();
        const task = find([id])[0];
        if (!task) return;
        if (activeSessionId) {
          router.push("/timer");
          return;
        }
        const planned = task.estimateMinutes && task.estimateMinutes > 0 ? task.estimateMinutes : undefined;
        const closing = isClosingSession();
        const session = await startSession(id, undefined, planned);
        if (session || useApp.getState().activeSessionId) {
          router.push("/timer");
          return;
        }
        const refused = useApp.getState().error;
        notify({
          tone: "error",
          title: closing ? "The last timer is still saving" : "Couldn't start the timer",
          description: closing
            ? "Wait until it finishes, then start another."
            : refused || `"${task.title}" was not started. Check your connection and try again.`,
        });
        if (refused) useApp.getState().clearError();
      },
    };
  }, [archiveOne, notify, router]);
}

export type TaskActions = ReturnType<typeof useTaskActions>;
