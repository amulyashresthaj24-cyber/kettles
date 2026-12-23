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
