/**
 * Timer finish-sheet clock math. The inputs are clock times, not dates, so an
 * overnight session has to keep the start day's calendar and roll the end
 * forward when it lands before the start. A session that already ended on a
 * later day keeps that end day, or saving the same clocks would collapse it.
 */

import { localDayStart, rollOvernightEnd } from "./local-day";

/** Place the end clock on the session's end day. Same-day earlier clocks still roll overnight. */
function endOnSessionDays(startedAt: number, startDayMs: number, endClock: string, endDayMs?: number): number {
  const endAnchor = endDayMs ?? startDayMs;
  const endedAt = timeOnDay(endAnchor, endClock);
  if (localDayStart(endAnchor) === localDayStart(startDayMs)) {
    return rollOvernightEnd(startedAt, endedAt);
  }
  return endedAt;
}

export function timeOnDay(dayMs: number, hhmm: string): number {
  const [hours, minutes] = hhmm.split(":").map(Number);
  const date = new Date(dayMs);
  date.setHours(hours || 0, minutes || 0, 0, 0);
  return date.getTime();
}

function parseClock(hhmm: string): { hours: number; minutes: number } | null {
  const match = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(hhmm);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return { hours, minutes };
}

/**
 * Wall-clock bounds for the finish-sheet Started/Ended fields.
 * The start stays on the session's calendar day. An earlier end rolls forward
 * only when the session ended on that same day. Pass `endDayMs` when the
 * session already ended on a later day.
 */
export function boundsFromClockTimes(
  dayMs: number,
  start: string,
  end: string,
  endDayMs?: number
): { startedAt: number; endedAt: number } | null {
  const startClock = parseClock(start);
  const endClock = parseClock(end);
  if (!startClock || !endClock) return null;
  const startedAt = timeOnDay(dayMs, start);
  const endedAt = endOnSessionDays(startedAt, dayMs, end, endDayMs);
  if (!Number.isFinite(startedAt) || !Number.isFinite(endedAt) || endedAt <= startedAt) return null;
  return { startedAt, endedAt };
}

/**
 * Notes store elapsed seconds from the session start. Moving the start has to
 * keep each note on the same wall clock. Epoch-millisecond stamps stay put.
 */
export function notesAfterStartShift<T extends { timestamp: number }>(
  notes: T[] | undefined,
  previousStartedAt: number,
  nextStartedAt: number
): T[] | undefined {
  if (!notes?.length || previousStartedAt === nextStartedAt) return notes;
  const deltaSec = Math.round((nextStartedAt - previousStartedAt) / 1000);
  return notes.map((note) => {
    if (note.timestamp >= 1e11) return note;
    return { ...note, timestamp: Math.max(0, note.timestamp - deltaSec) };
  });
}

function shortDay(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/**
 * Logged seconds for the finish-sheet Minutes field.
 * Empty or zero falls back to the clock span. Minutes longer than that span
 * are refused so the timesheet cannot show more hours than the window.
 */
export function adjustedLogSeconds(minutes: string, computed: number, wallSeconds: number): number | null {
  const parsed = Number(minutes);
  const seconds = parsed > 0 ? parsed * 60 : computed;
  if (!Number.isFinite(seconds) || seconds < 0 || seconds > wallSeconds) return null;
  return seconds;
}

/** Finish-sheet label for the session window. Overnight work is not "Today". */
export function finishWindowLabel(startedAt: number, endedAt: number, now: number): string {
  const startDay = localDayStart(startedAt);
  const endDay = localDayStart(endedAt);
  if (startDay === endDay) {
    return startDay === localDayStart(now) ? "Today" : shortDay(startedAt);
  }
  return `${shortDay(startedAt)} – ${shortDay(endedAt)}`;
}

/** Seconds between two clock times. An end before the start is the next day when both fall on `dayMs`. */
export function durationBetweenClockTimes(
  dayMs: number,
  start: string,
  end: string,
  endDayMs?: number
): number {
  const startedAt = timeOnDay(dayMs, start);
  const endedAt = endOnSessionDays(startedAt, dayMs, end, endDayMs);
  return Math.max(0, Math.round((endedAt - startedAt) / 1000));
}

/**
 * Worked seconds inside an adjusted clock span.
 * A paused timer's wall clock includes the break; the logged duration does not.
 */
export function workedSecondsBetweenClockTimes(
  session: { startedAt: number; durationSeconds: number; frozenAt?: number | null },
  start: string,
  end: string
): number {
  const closedAt = session.frozenAt ?? session.startedAt + session.durationSeconds * 1000;
  const wall = durationBetweenClockTimes(session.startedAt, start, end, closedAt);
  const paused = Math.max(0, Math.round((closedAt - session.startedAt) / 1000) - session.durationSeconds);
  return Math.max(0, wall - paused);
}
