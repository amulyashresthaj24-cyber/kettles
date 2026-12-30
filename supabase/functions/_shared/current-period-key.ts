/**
 * Current week/month/year key in an IANA timezone.
 * Keep in sync with `currentPeriodKey` in src/lib/report/share-period.ts.
 */

export type PeriodMode = "week" | "month" | "year";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function getTzParts(ms: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
  };
}

function isoWeekFromLocal(year: number, month: number, day: number) {
  const utc = Date.UTC(year, month - 1, day);
  const date = new Date(utc);
  const dayNum = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - dayNum + 3);
  const isoYear = date.getUTCFullYear();
  const yearStart = Date.UTC(isoYear, 0, 1);
  const week = Math.ceil(((date.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return { year: isoYear, week };
}

/** Build the period key for "now" in `timeZone`. */
export function currentPeriodKey(
  periodMode: PeriodMode,
  timeZone: string,
  now = Date.now()
): string {
  const p = getTzParts(now, timeZone);
  if (periodMode === "year") return String(p.year);
  if (periodMode === "month") return `${p.year}-${pad2(p.month)}`;
  const { year, week } = isoWeekFromLocal(p.year, p.month, p.day);
  return `${year}-W${pad2(week)}`;
}
