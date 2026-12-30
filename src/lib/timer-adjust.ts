/**
 * Timer finish-sheet clock math. The inputs are clock times, not dates, so an
 * overnight session has to keep the start day's calendar and roll the end
 * forward when it lands before the start.
 */

import { rollOvernightEnd } from "./local-day";

export function timeOnDay(dayMs: number, hhmm: string): number {
  const [hours, minutes] = hhmm.split(":").map(Number);
  const date = new Date(dayMs);
  date.setHours(hours || 0, minutes || 0, 0, 0);
  return date.getTime();
}

/** Seconds between two clock times on `dayMs`. An end before the start is the next day. */
export function durationBetweenClockTimes(dayMs: number, start: string, end: string): number {
  const startedAt = timeOnDay(dayMs, start);
  const endedAt = rollOvernightEnd(startedAt, timeOnDay(dayMs, end));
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
  const wall = durationBetweenClockTimes(session.startedAt, start, end);
  const closedAt = session.frozenAt ?? session.startedAt + session.durationSeconds * 1000;
  const paused = Math.max(0, Math.round((closedAt - session.startedAt) / 1000) - session.durationSeconds);
  return Math.max(0, wall - paused);
}
