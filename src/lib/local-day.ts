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

function pad2(n: number) {
  return n.toString().padStart(2, "0");
}

/** Local `YYYY-MM-DD` for a date input. */
export function localDateInputValue(ms: number): string {
  const date = new Date(ms);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Combine local date (`YYYY-MM-DD`) and time (`HH:mm`) into epoch ms. */
export function combineLocalDateTime(dateStr: string, timeStr: string): number {
  const [year, month, day] = dateStr.split("-").map(Number);
  const [hours, minutes] = timeStr.split(":").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1, hours ?? 0, minutes ?? 0, 0, 0).getTime();
}

/**
 * Start and end from date fields and clocks.
 * The same start and end date still rolls an earlier end clock onto the next day.
 * A later end date keeps a session that finished after that next morning.
 */
export function rangeFromDateClocks(
  startDate: string,
  from: string,
  endDate: string,
  to: string
): { startedAt: number; endedAt: number } {
  const startedAt = combineLocalDateTime(startDate, from);
  const endDay = endDate || startDate;
  let endedAt = combineLocalDateTime(endDay, to);
  if (endDay === startDate) endedAt = rollOvernightEnd(startedAt, endedAt);
  return { startedAt, endedAt };
}

/**
 * Day a new time log should land on for the report period being viewed.
 * Today stays today when it falls in the period. A past period uses its last
 * day, and a future period uses its first day, so the new log appears there.
 */
export function defaultTimeLogAnchor(periodStart: number, periodEnd: number, now = Date.now()): number {
  if (now >= periodStart && now <= periodEnd) return now;
  if (now > periodEnd) return periodEnd;
  return periodStart;
}

function localClockInput(ms: number): string {
  const date = new Date(ms);
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

/**
 * Default clocks for a new time log opened today: the hour that just ended.
 * After midnight that hour started yesterday, so both dates are named. Putting
 * both clocks on today would roll the end onto tomorrow.
 */
export function lastHourInputs(now = Date.now()): {
  date: string;
  endDate: string;
  from: string;
  to: string;
} {
  const start = now - 60 * 60_000;
  return {
    date: localDateInputValue(start),
    endDate: localDateInputValue(now),
    from: localClockInput(start),
    to: localClockInput(now),
  };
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
