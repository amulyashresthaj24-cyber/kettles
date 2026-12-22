import { CalendarBlank } from "@/components/ui/icon";
import { PRIORITY_LABELS, STATUS_LABELS, describeDue } from "@/lib/task-view";
import type { Task, TaskStatus, Urgency } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CheckMark({ size = 12, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" fill="none" className={className} aria-hidden>
      <path d="M2.5 6.25L5 8.75L9.5 3.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const STATUS_COLOR: Record<TaskStatus, string> = {
  todo: "text-text-faint",
  doing: "text-warning",
  done: "text-success",
};

/** Empty, half full, checked. Readable by shape, so colour is never the only cue. */
export function StatusIcon({ status, size = 16, className }: { status: TaskStatus; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      role="img"
      aria-label={STATUS_LABELS[status]}
      className={cn("shrink-0", STATUS_COLOR[status], className)}
    >
      {status === "done" ? (
        <>
          <circle cx="8" cy="8" r="7" fill="currentColor" />
          <path d="M5 8.2L7.1 10.3L11 6" stroke="var(--on-accent)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      ) : (
        <>
          <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
          {status === "doing" && <path d="M8 4.25a3.75 3.75 0 0 1 0 7.5z" fill="currentColor" />}
        </>
      )}
    </svg>
  );
}

const PRIORITY_COLOR: Record<Urgency, string> = {
  urgent: "text-error",
  high: "text-warning",
  normal: "text-success",
  low: "text-text-faint",
};
const PRIORITY_BARS: Record<Exclude<Urgency, "urgent">, number> = { high: 3, normal: 2, low: 1 };

/** Bars fill with priority. Urgent is a solid block with a mark in it. */
export function PriorityIcon({ urgency, size = 16, className }: { urgency: Urgency; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      role="img"
      aria-label={`${PRIORITY_LABELS[urgency]} priority`}
      className={cn("shrink-0", PRIORITY_COLOR[urgency], className)}
    >
      {urgency === "urgent" ? (
        <>
          <rect x="1.5" y="1.5" width="13" height="13" rx="3" fill="currentColor" />
          <path d="M8 4.5v4.25M8 11.2v.3" stroke="var(--surface-raised)" strokeWidth="1.75" strokeLinecap="round" />
        </>
      ) : (
        [0, 1, 2].map((bar) => (
          <rect
            key={bar}
            x={2 + bar * 4.5}
            y={9.5 - bar * 3.5}
            width="3"
            height={4.5 + bar * 3.5}
            rx="1"
            fill="currentColor"
            opacity={bar < PRIORITY_BARS[urgency] ? 1 : 0.28}
          />
        ))
      )}
    </svg>
  );
}

export function DueTag({ task, className }: { task: Pick<Task, "dateRange" | "status">; className?: string }) {
  const due = describeDue(task);
  if (!due) return null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 text-[12px]",
        due.tone === "overdue" ? "text-error" : due.tone === "today" ? "text-warning" : "text-text-muted",
        className
      )}
      title={due.tone === "overdue" ? "Overdue" : "Due date"}
    >
      <CalendarBlank size={12} aria-hidden />
      {due.label}
    </span>
  );
}
