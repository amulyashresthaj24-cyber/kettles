/**
 * What the Analog display draws, worked out from sessions. Pure: no store, no
 * clock. Pass `now` in. The kettle's heat is in kettle-heat.ts.
 */

import { localDayEnd, localHourOfDay } from "./local-day";
import { reconcileSessionBounds } from "./report/data";
import { activeSince, elapsedSecondsFor, hasTruthfulTimeline } from "./session-timeline";
import { normalizeSession } from "./store/model";
import type { Session } from "./types";

const MINUTE = 60_000;

/* --- The day strip -------------------------------------------------------- */

export type DayCell = "off" | "billable" | "internal" | "draft" | "live";

export interface DayBlock {
  start: number;
  end: number;
  kind: Exclude<DayCell, "off">;
  taskId: string;
}

export interface DayStrip {
  /** First and last hour drawn, 0 to 24. */
  fromHour: number;
  toHour: number;
  cells: DayCell[];
  /** For each cell, the index in `blocks` it shows. -1 when unlit. */
  owners: number[];
  blocks: DayBlock[];
  /** Where "now" falls, 0 to 1 across the strip. Null when it is off the strip. */
  now: number | null;
  /** The longest stretch with nothing logged between two pieces of work. */
  gap: { start: number; end: number } | null;
}

/** Strip resolution. Six cells to the hour. */
export const CELL_MINUTES = 10;
const CELLS_PER_HOUR = 60 / CELL_MINUTES;

/** A shorter break than this is a break, not a hole in the day. */
const GAP_MINUTES = 45;
/** The working day the strip always shows, stretched when work falls outside it. */
const DEFAULT_HOURS = [7, 21] as const;

function blockFor(session: Session, now: number): DayBlock | null {
  const state = normalizeSession(session).state ?? "confirmed";
  if (state === "discarded") return null;
  const base = { taskId: session.taskId };
  if (!session.endedAt) {
    if (state === "running") {
      return { ...base, kind: "live", start: Math.min(session.startedAt, activeSince(session)), end: now };
    }
    const end = session.frozenAt ?? session.startedAt + (session.durationSeconds ?? 0) * 1000;
    return { ...base, kind: "live", start: session.startedAt, end };
  }
  const seconds = session.durationSeconds ?? 0;
  const bounds = hasTruthfulTimeline(session)
    ? { startedAt: session.startedAt, endedAt: session.endedAt }
    : reconcileSessionBounds(session.startedAt, session.endedAt, seconds);
  const kind = state === "draft" ? "draft" : session.billable ? "billable" : "internal";
  return { ...base, kind, start: bounds.startedAt, end: bounds.endedAt };
}

/** Live wins over logged, logged over draft, billable over internal. */
const RANK: Record<DayCell, number> = { off: 0, draft: 1, internal: 2, billable: 3, live: 4 };

/** One local day of sessions as lit and unlit cells. */
export function dayStrip(sessions: Session[], dayStart: number, now: number): DayStrip {
  const dayEnd = localDayEnd(dayStart);
  const blocks = sessions
    .map((session) => blockFor(session, now))
    .filter((block): block is DayBlock => !!block && block.end > dayStart && block.start < dayEnd)
    .map((block) => ({ ...block, start: Math.max(block.start, dayStart), end: Math.min(block.end, dayEnd) }))
    .sort((a, b) => a.start - b.start);

  const hourOf = (time: number) => localHourOfDay(time, dayStart, dayEnd);
  const today = now >= dayStart && now < dayEnd;
  const reach = [...blocks.flatMap((b) => [b.start, b.end]), ...(today ? [now] : [])].map(hourOf);
  const fromHour = Math.floor(Math.min(DEFAULT_HOURS[0], ...reach));
  const toHour = Math.min(24, Math.ceil(Math.max(DEFAULT_HOURS[1], ...reach)));

  const cells: DayCell[] = Array.from({ length: (toHour - fromHour) * CELLS_PER_HOUR }, () => "off");
  const owners = cells.map(() => -1);
  for (const [index, block] of Array.from(blocks.entries())) {
    // Rounded to whole cells, but anything logged lights at least one.
    const first = Math.min(cells.length - 1, Math.max(0, Math.round((hourOf(block.start) - fromHour) * CELLS_PER_HOUR)));
    const last = Math.max(first + 1, Math.round((hourOf(block.end) - fromHour) * CELLS_PER_HOUR));
    for (let i = first; i < Math.min(last, cells.length); i++) {
      if (RANK[block.kind] <= RANK[cells[i]]) continue;
      cells[i] = block.kind;
      owners[i] = index;
    }
  }

  let gap: DayStrip["gap"] = null;
  let reached = blocks[0]?.end ?? 0;
  for (const block of blocks.slice(1)) {
    const length = block.start - reached;
    if (length >= GAP_MINUTES * MINUTE && length > (gap ? gap.end - gap.start : 0)) {
      gap = { start: reached, end: block.start };
    }
    reached = Math.max(reached, block.end);
  }

  const at = (hourOf(now) - fromHour) / (toHour - fromHour);
  return { fromHour, toHour, cells, owners, blocks, now: today && at >= 0 && at <= 1 ? at : null, gap };
}

/* --- The week ------------------------------------------------------------- */

export interface WeekDay {
  start: number;
  billable: number;
  internal: number;
}

/** Seconds logged on each of the seven days from `weekStart`, by the day the session ended. */
export function weekDays(sessions: Session[], weekStart: number): WeekDay[] {
  const first = new Date(weekStart);
  const starts = Array.from({ length: 8 }, (_, i) =>
    new Date(first.getFullYear(), first.getMonth(), first.getDate() + i).getTime()
  );
  const days = starts.slice(0, 7).map((start) => ({ start, billable: 0, internal: 0 }));
  for (const session of sessions) {
    if (!session.endedAt || normalizeSession(session).state !== "confirmed") continue;
    const endedAt = session.endedAt;
    let index = -1;
    for (let i = 0; i < 7; i++) {
      if (endedAt >= starts[i] && endedAt < starts[i + 1]) {
        index = i;
        break;
      }
    }
    if (index >= 0) days[index][session.billable ? "billable" : "internal"] += elapsedSecondsFor(session, endedAt);
  }
  return days;
}

/** Lit blocks out of `total`. Anything above zero lights one; only a full bar lights all. */
export function litBlocks(fraction: number, total: number): number {
  if (!(fraction > 0)) return 0;
  if (fraction >= 1) return total;
  return Math.min(total - 1, Math.max(1, Math.round(fraction * total)));
}
