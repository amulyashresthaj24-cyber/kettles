/**
 * Local calendar-day bounds. Adding 24 hours to midnight is wrong on a
 * daylight-saving change, when the local day is 23 or 25 hours long.
 */

/** Local midnight at the start of the calendar day containing `ms`. */
export function localDayStart(ms: number): number {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Exclusive end of that local calendar day: the next local midnight. */
export function localDayEnd(ms: number): number {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
}

export function localDayBounds(ms: number): { start: number; end: number } {
  return { start: localDayStart(ms), end: localDayEnd(ms) };
}

/**
 * Same wall-clock time on a later local calendar day.
 * Adding 24 hours is wrong on a daylight-saving change.
 */
export function addLocalDaysSameClock(ms: number, days: number): number {
  const date = new Date(ms);
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + days,
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
    date.getMilliseconds()
  ).getTime();
}

/**
 * Same wall-clock time on the next local calendar day.
 * Adding 24 hours is wrong on a daylight-saving change.
 */
export function nextLocalDaySameClock(ms: number): number {
  return addLocalDaysSameClock(ms, 1);
}

/** If `endedAt` is before `startedAt`, treat the end as the next local day. */
export function rollOvernightEnd(startedAt: number, endedAt: number): number {
  return endedAt < startedAt ? nextLocalDaySameClock(endedAt) : endedAt;
}

/**
 * Clock hour on the local day, 0 at midnight and 24 at the next midnight.
 * Uses the wall clock so a spring-forward morning stays on the hour the user sees.
 */
export function localHourOfDay(ms: number, dayStart: number, dayEnd: number): number {
  if (ms <= dayStart) return 0;
  if (ms >= dayEnd) return 24;
  const date = new Date(ms);
  return (
    date.getHours() +
    date.getMinutes() / 60 +
    date.getSeconds() / 3600 +
    date.getMilliseconds() / 3_600_000
  );
}
