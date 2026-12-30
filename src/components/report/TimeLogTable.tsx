"use client";

import { CheckCircle, Circle } from "@/components/ui/icon";
import { formatDuration, formatCurrency } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { TimeLogRow } from "@/lib/report/data";
import { calendarDayKey } from "@/lib/report-dates";
import { ReportEmptyState } from "./ReportCard";
import { ProjectMark } from "@/components/ProjectMark";

const GRID = "grid grid-cols-[minmax(0,1fr)_130px_120px_150px_130px_80px_90px] items-center";

interface TimeLogTableProps {
  logs: TimeLogRow[];
  totalSeconds: number;
  totalEarningsCents: number;
  /** Insert a subtotal header row whenever the day changes (only sensible for date sorts). */
  groupByDay?: boolean;
  /** Session notes. Owner report shows them; public shares follow the share option. */
  showNotes?: boolean;
  onEdit?: (log: TimeLogRow) => void;
  /** Shared reports print the owner's clock, not the viewer's. */
  timeZone?: string;
}

const fmtDate = (ts: number, timeZone?: string) =>
  new Date(ts).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(timeZone ? { timeZone } : {}),
  });
const fmtTime = (ts: number, timeZone?: string) =>
  new Date(ts).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  });

export function TimeLogTable({
  logs,
  totalSeconds,
  totalEarningsCents,
  groupByDay,
  showNotes = true,
  onEdit,
  timeZone,
}: TimeLogTableProps) {
  if (logs.length === 0) {
    return (
      <ReportEmptyState spot="sessions" message="No sessions for this period. Try Week/Month/Year, clear filters, or add an entry." />
    );
  }

  // Precompute per-day subtotals for group headers.
  const daySeconds = new Map<string, number>();
  if (groupByDay) {
    for (const log of logs) {
      const key = calendarDayKey(log.startedAt, timeZone);
      daySeconds.set(key, (daySeconds.get(key) ?? 0) + log.seconds);
    }
  }

  let lastDay: string | null = null;

  return (
    <>
    <div className="flex flex-col md:hidden">
      {logs.map((log) => {
        const dayKey = calendarDayKey(log.startedAt, timeZone);
        const showDayHeader = groupByDay && dayKey !== lastDay;
        lastDay = dayKey;
        return (
          <div key={log.id}>
            {showDayHeader && (
              <div
                className="flex items-center justify-between px-4 py-2"
                style={{ borderBottom: "1px solid var(--border-subtle)", background: "var(--canvas)" }}
              >
                <span className="text-[12px] font-semibold text-text-secondary">{fmtDate(log.startedAt, timeZone)}</span>
                <span className="text-[12px] tabular-nums text-text-muted">{formatDuration(daySeconds.get(dayKey) ?? 0)}</span>
              </div>
            )}
            <div
              role={onEdit ? "button" : undefined}
              tabIndex={onEdit ? 0 : undefined}
              onClick={() => onEdit?.(log)}
              onKeyDown={(e) => {
                if (!onEdit) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onEdit(log);
                }
              }}
              className={cn("flex flex-col gap-2 px-4 py-3", onEdit && "cursor-pointer")}
              style={{ borderBottom: "1px solid var(--border-subtle)" }}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0 text-[14px] font-medium text-text-primary">{log.taskTitle}</span>
                <span className="shrink-0 text-[13px] font-medium tabular-nums text-text-primary">{formatDuration(log.seconds)}</span>
              </div>
              {showNotes && log.description && (
                <p className="text-[12px] text-text-muted line-clamp-2">{log.description}</p>
              )}
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-text-muted">
                <span>{log.projectName}</span>
                <span>{log.clientName}</span>
                <span className="tabular-nums">{fmtTime(log.startedAt, timeZone)} – {fmtTime(log.endedAt, timeZone)}</span>
                {log.earningsCents > 0 && <span className="tabular-nums text-text-secondary">{formatCurrency(log.earningsCents)}</span>}
              </div>
            </div>
          </div>
        );
      })}
      <div className="flex items-center justify-between px-4 py-3" style={{ background: "var(--surface-mid)" }}>
        <span className="text-[12px] font-semibold uppercase tracking-[0.04em] text-text-faint">Total</span>
        <span className="text-[13px] font-semibold tabular-nums text-text-primary">
          {formatDuration(totalSeconds)}
          {totalEarningsCents > 0 ? ` · ${formatCurrency(totalEarningsCents)}` : ""}
        </span>
      </div>
    </div>
    <div className="hidden flex-col md:flex">
      {(() => {
        lastDay = null;
        return null;
      })()}
      <div
        className={cn(GRID, "px-5 py-2")}
        style={{ borderBottom: "1px solid var(--border-subtle)", background: "var(--surface-mid)" }}
      >
        <HeaderCell>Task</HeaderCell>
        <HeaderCell>Project</HeaderCell>
        <HeaderCell>Client</HeaderCell>
        <HeaderCell>Tags</HeaderCell>
        <HeaderCell>Time</HeaderCell>
        <HeaderCell>Duration</HeaderCell>
        <HeaderCell>Earnings</HeaderCell>
      </div>

      {logs.map((log) => {
        const dayKey = calendarDayKey(log.startedAt, timeZone);
        const showDayHeader = groupByDay && dayKey !== lastDay;
        lastDay = dayKey;
        return (
          <div key={log.id}>
            {showDayHeader && (
              <div
                className="flex items-center justify-between px-5 py-2"
                style={{ borderBottom: "1px solid var(--border-subtle)", background: "var(--canvas)" }}
              >
                <span className="text-[12px] font-semibold text-text-secondary">
                  {fmtDate(log.startedAt, timeZone)}
                </span>
                <span className="text-[12px] tabular-nums text-text-muted">
                  {formatDuration(daySeconds.get(dayKey) ?? 0)}
                </span>
              </div>
            )}
            <div
              role={onEdit ? "button" : undefined}
              tabIndex={onEdit ? 0 : undefined}
              onClick={() => onEdit?.(log)}
              onKeyDown={(e) => {
                if (!onEdit) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onEdit(log);
                }
              }}
              className={cn(
                GRID,
                "px-5 py-3 hover:bg-surface-mid transition-colors",
                onEdit && "cursor-pointer"
              )}
              style={{ borderBottom: "1px solid var(--border-subtle)" }}
              title={onEdit ? "Click to edit" : undefined}
            >
              <div className="flex flex-col gap-0.5 min-w-0 pr-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  {log.taskStatus === "done" ? (
                    <CheckCircle size={13} className="text-success shrink-0" />
                  ) : (
                    <Circle size={13} className="text-text-faint shrink-0" />
                  )}
                  <span className="text-[13px] text-text-primary truncate">{log.taskTitle}</span>
                  {log.billable && (
                    <span className="shrink-0 px-1.5 py-0.5 rounded-xs text-[10px] font-medium bg-[var(--completed-wash)] text-success">
                      $
                    </span>
                  )}
                  {log.billed && (
                    <span className="shrink-0 px-1.5 py-0.5 rounded-xs text-[10px] font-medium bg-accent/[0.12] text-accent">
                      Billed
                    </span>
                  )}
                </div>
                {showNotes && log.description && (
                  <p className="pl-[22px] text-[11px] text-text-muted truncate">{log.description}</p>
                )}
              </div>
              <div className="flex items-center gap-1.5 min-w-0 pr-2">
                <ProjectMark
                  project={{
                    name: log.projectName,
                    color: log.color,
                    icon: log.projectIcon,
                    logoPath: log.projectLogoPath,
                    logoUrl: log.projectLogoUrl,
                  }}
                  size={14}
                />
                <span className="text-[12px] text-text-secondary truncate">{log.projectName}</span>
              </div>
              <span className="text-[12px] text-text-muted truncate pr-2">{log.clientName}</span>
              <div className="flex items-center gap-1 flex-wrap pr-2 min-w-0">
                {log.tags.length === 0 ? (
                  <span className="text-[11px] text-text-faint">–</span>
                ) : (
                  log.tags.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 rounded-xs text-[10px] font-medium bg-surface-mid text-text-secondary truncate max-w-[80px]"
                    >
                      {tag}
                    </span>
                  ))
                )}
                {log.tags.length > 3 && (
                  <span className="text-[10px] text-text-faint">+{log.tags.length - 3}</span>
                )}
              </div>
              <span className="text-[12px] text-text-muted tabular-nums">
                {fmtTime(log.startedAt, timeZone)} – {fmtTime(log.endedAt, timeZone)}
              </span>
              <span className="text-[13px] tabular-nums font-medium text-text-primary">
                {formatDuration(log.seconds)}
              </span>
              <span className="text-[13px] tabular-nums text-text-secondary">
                {log.earningsCents > 0 ? formatCurrency(log.earningsCents) : "–"}
              </span>
            </div>
          </div>
        );
      })}

      <div className={cn(GRID, "px-5 py-3")} style={{ background: "var(--surface-mid)" }}>
        <span className="text-[12px] font-semibold text-text-faint uppercase tracking-[0.04em]">Total</span>
        <span />
        <span />
        <span />
        <span />
        <span className="text-[13px] tabular-nums font-semibold text-text-primary">
          {formatDuration(totalSeconds)}
        </span>
        <span className="text-[13px] tabular-nums font-semibold text-text-primary">
          {totalEarningsCents > 0 ? formatCurrency(totalEarningsCents) : "–"}
        </span>
      </div>
    </div>
    </>
  );
}

function HeaderCell({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[11px] uppercase tracking-[0.05em] text-text-faint font-medium">
      {children}
    </span>
  );
}
