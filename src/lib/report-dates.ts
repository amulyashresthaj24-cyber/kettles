// Shared date-range helpers for reporting. Weeks are ISO: Monday-first.
export const WEEK_STARTS_ON = 1;

export interface DateRange {
  start: Date;
  end: Date;
  label: string;
  /** Stable id for filenames/keys: "2026-W27" | "2026-07" | "2026" */
  key: string;
}

const DAY_MS = 86_400_000;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function shortDate(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** ISO-8601 week number (week containing the first Thursday of the year). */
function isoWeek(d: Date): { year: number; week: number } {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = (date.getUTCDay() + 6) % 7; // Mon=0..Sun=6
  date.setUTCDate(date.getUTCDate() - dayNum + 3); // nearest Thursday
  const isoYear = date.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / DAY_MS + 1) / 7);
  return { year: isoYear, week };
}

export function getWeekRange(offset: number, from: Date = new Date()): DateRange {
  const dayOfWeek = from.getDay(); // 0=Sun..6=Sat
  const monday = new Date(from);
  monday.setDate(from.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1) + offset * 7);
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  const { year, week } = isoWeek(monday);
  const label =
    offset === 0 ? "This week"
    : offset === -1 ? "Last week"
    : `${shortDate(monday)} – ${shortDate(sunday)}`;
  return { start: monday, end: sunday, label, key: `${year}-W${pad2(week)}` };
}

export function getMonthRange(offset: number, from: Date = new Date()): DateRange {
  const d = new Date(from.getFullYear(), from.getMonth() + offset, 1);
  const start = new Date(d.getFullYear(), d.getMonth(), 1);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
  const label =
    offset === 0
      ? "This month"
      : d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  return { start, end, label, key: `${d.getFullYear()}-${pad2(d.getMonth() + 1)}` };
}

/** Week and month offsets from a report URL. A bad cursor stays on the current period. */
export function parseReportCursor(raw: string | null, fallback = 0): number {
  if (raw == null || raw.trim() === "") return fallback;
  const value = Number(raw);
  return Number.isInteger(value) ? value : fallback;
}

/**
 * Year from a report URL. A missing or non-integer cursor stays unset, because
 * the week/month fallback of 0 is a real year here, not "this year".
 */
export function parseReportYear(raw: string | null): number | null {
  if (raw == null || raw.trim() === "") return null;
  const value = Number(raw);
  if (!Number.isInteger(value) || !reportYearIsUsable(value)) return null;
  return value;
}

/** A year the report can actually open. Out-of-range years become Invalid Date. */
export function reportYearIsUsable(year: number): boolean {
  if (!Number.isInteger(year)) return false;
  const range = getYearRange(year);
  return (
    Number.isFinite(range.start.getTime()) &&
    Number.isFinite(range.end.getTime()) &&
    range.start.getFullYear() === year
  );
}

/** A week or month offset whose range is a real calendar span. */
export function reportOffsetIsUsable(mode: "week" | "month", offset: number): boolean {
  if (!Number.isInteger(offset)) return false;
  const range = mode === "week" ? getWeekRange(offset) : getMonthRange(offset);
  return Number.isFinite(range.start.getTime()) && Number.isFinite(range.end.getTime());
}

export function getYearRange(year: number): DateRange {
  // `new Date(99, 0, 1)` is 1999. setFullYear keeps the year the report asked for.
  const start = new Date(2000, 0, 1);
  start.setFullYear(year, 0, 1);
  start.setHours(0, 0, 0, 0);
  const end = new Date(2000, 0, 1);
  end.setFullYear(year, 11, 31);
  end.setHours(23, 59, 59, 999);
  const label = year === new Date().getFullYear() ? "This year" : String(year);
  return { start, end, label, key: String(year) };
}

/** Start-of-day Date for each day in the range (inclusive). */
export function eachDayOf(range: DateRange): Date[] {
  const days: Date[] = [];
  const cursor = new Date(range.start);
  cursor.setHours(0, 0, 0, 0);
  while (cursor.getTime() <= range.end.getTime()) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export interface CalendarParts {
  year: number;
  month: number;
  day: number;
  /** Sunday = 0, matching `Date#getDay`. */
  weekday: number;
  hour: number;
}

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

/** Calendar fields for an instant. Without a zone, these are the runtime's local fields. */
export function calendarParts(ms: number, timeZone?: string): CalendarParts {
  if (!timeZone) {
    const date = new Date(ms);
    return {
      year: date.getFullYear(),
      month: date.getMonth() + 1,
      day: date.getDate(),
      weekday: date.getDay(),
      hour: date.getHours(),
    };
  }
  const bag: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    hourCycle: "h23",
  }).formatToParts(new Date(ms))) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    weekday: WEEKDAY_INDEX[bag.weekday] ?? 0,
    hour: Number(bag.hour) % 24,
  };
}

export function calendarDayKey(ms: number, timeZone?: string): string {
  if (!timeZone) return new Date(ms).toDateString();
  const parts = calendarParts(ms, timeZone);
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function calendarDayLabel(ms: number, timeZone?: string): string {
  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(timeZone ? { timeZone } : {}),
  });
}

/**
 * Clock range for a timesheet row. A session that ended on a later day names
 * that day, or a later end clock looks like a short same-day window.
 */
export function formatClockRange(startedAt: number, endedAt: number, timeZone?: string): string {
  const clock = (ms: number) =>
    new Date(ms).toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      ...(timeZone ? { timeZone } : {}),
    });
  const start = clock(startedAt);
  const end = clock(endedAt);
  if (calendarDayKey(startedAt, timeZone) === calendarDayKey(endedAt, timeZone)) {
    return `${start} – ${end}`;
  }
  return `${start} – ${calendarDayLabel(endedAt, timeZone)}, ${end}`;
}

/** Inclusive calendar days in the range. A zone counts the owner's days, not the viewer's. */
export function rangeDayCount(range: DateRange, timeZone?: string): number {
  if (!timeZone) return eachDayOf(range).length;
  const start = calendarParts(range.start.getTime(), timeZone);
  const end = calendarParts(range.end.getTime(), timeZone);
  const startUtc = Date.UTC(start.year, start.month - 1, start.day);
  const endUtc = Date.UTC(end.year, end.month - 1, end.day);
  return Math.round((endUtc - startUtc) / DAY_MS) + 1;
}

/** Each owner calendar day in the range, as a UTC noon instant on that date. */
export function eachZonedDay(range: DateRange, timeZone: string): number[] {
  const start = calendarParts(range.start.getTime(), timeZone);
  const count = rangeDayCount(range, timeZone);
  const days: number[] = [];
  for (let i = 0; i < count; i += 1) {
    days.push(Date.UTC(start.year, start.month - 1, start.day + i, 12));
  }
  return days;
}

/** ISO weeks (Mon–Sun) intersecting the range, in order. */
export function eachWeekOf(range: DateRange): DateRange[] {
  const weeks: DateRange[] = [];
  let week = getWeekRange(0, range.start);
  while (week.start.getTime() <= range.end.getTime()) {
    weeks.push({ ...week, label: `${shortDate(week.start)} – ${shortDate(week.end)}` });
    week = getWeekRange(1, week.start);
  }
  return weeks;
}

/** Calendar months intersecting the range, in order. */
export function eachMonthOf(range: DateRange): DateRange[] {
  const months: DateRange[] = [];
  let month = getMonthRange(0, range.start);
  while (month.start.getTime() <= range.end.getTime()) {
    months.push({
      ...month,
      label: month.start.toLocaleDateString("en-US", { month: "long", year: "numeric" }),
    });
    month = getMonthRange(1, month.start);
  }
  return months;
}

export function formatRangeForFilename(range: DateRange): string {
  return range.key.replace(/[^0-9A-Za-z-]/g, "-").toLowerCase();
}
