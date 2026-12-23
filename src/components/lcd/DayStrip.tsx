"use client";

import { useMemo, useState } from "react";
import { AddTimeLogDialog } from "@/components/report/AddTimeLogDialog";
import { Button } from "@/components/ui/button";
import { Plus } from "@/components/ui/icon";
import { formatDuration, formatWallTime } from "@/lib/format";
import { dayStrip, type DayBlock } from "@/lib/lcd";
import { useApp } from "@/lib/store-supabase";
import type { Session } from "@/lib/types";
import { useNow } from "@/lib/use-now";

const KINDS: { kind: DayBlock["kind"]; label: string }[] = [
  { kind: "billable", label: "Billable" },
  { kind: "internal", label: "Non-billable" },
  { kind: "draft", label: "Draft" },
];

function hourLabel(hour: number) {
  return `${hour % 12 || 12}${hour % 24 < 12 ? "am" : "pm"}`;
}

/**
 * Today as a row of LCD segments, ten minutes each. The unlit ones are the
 * point: the longest hole between two pieces of work can be filled from here.
 */
export function DayStrip({ sessions, dayStart }: { sessions: Session[]; dayStart: number }) {
  const now = useNow(30_000);
  const tasks = useApp((s) => s.tasks);
  const [filling, setFilling] = useState<{ start: number; end: number } | null>(null);
  const [adding, setAdding] = useState(false);
  const strip = useMemo(() => dayStrip(sessions, dayStart, now), [sessions, dayStart, now]);
  const names = useMemo(() => {
    const titles = new Map(tasks.map((task) => [task.id, task.title]));
    return strip.blocks.map(
      (b) => `${titles.get(b.taskId) ?? "No task"}, ${formatWallTime(b.start)} to ${b.kind === "live" ? "now" : formatWallTime(b.end)}`
    );
  }, [strip, tasks]);

  const span = strip.toHour - strip.fromHour;
  const hours = Array.from({ length: Math.floor(span / 2) + 1 }, (_, i) => strip.fromHour + i * 2);
  const { gap } = strip;
  // The fills only need explaining once there is something other than billable time.
  const kinds = KINDS.filter(({ kind }) => strip.cells.includes(kind));
  const legend = kinds.some(({ kind }) => kind !== "billable") ? kinds : [];

  return (
    <div className="lcd-day">
      <div
        className="lcd-day-cells"
        role="img"
        aria-label={names.length ? `Today: ${names.join("; ")}` : "Nothing logged today"}
        style={{ gridTemplateColumns: `repeat(${strip.cells.length}, minmax(0, 1fr))` }}
      >
        {strip.cells.map((cell, i) => (
          <i key={i} data-kind={cell} data-hour={i % 6 === 0 && i > 0 ? "" : undefined} title={names[strip.owners[i]]} />
        ))}
        {strip.now !== null && <span className="lcd-day-now" style={{ left: `${strip.now * 100}%` }} />}
      </div>
      <div className="lcd-day-hours" aria-hidden>
        {hours.map((hour) => (
          <span key={hour} style={{ left: `${((hour - strip.fromHour) / span) * 100}%` }}>{hourLabel(hour)}</span>
        ))}
      </div>
      {(gap || legend.length > 0) && (
        <div className="lcd-day-note">
          {gap && (
            <p>
              Nothing logged {formatWallTime(gap.start)} to {formatWallTime(gap.end)} ({formatDuration((gap.end - gap.start) / 1000)})
              <Button
                size="xs"
                variant="secondary"
                onClick={() => {
                  setFilling(gap);
                  setAdding(true);
                }}
              >
                <Plus size={12} aria-hidden />
                Add time
              </Button>
            </p>
          )}
          {legend.length > 0 && (
            <ul>
              {legend.map(({ kind, label }) => (
                <li key={kind}><i data-kind={kind} />{label}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <AddTimeLogDialog open={adding} onClose={() => setAdding(false)} range={filling} />
    </div>
  );
}
