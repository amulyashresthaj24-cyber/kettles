import { describe, expect, it } from "vitest";
import { eachDayOf, formatClockRange, getMonthRange, getWeekRange, getYearRange, parseReportCursor, parseReportYear, rangeDayCount, reportOffsetIsUsable, reportYearIsUsable } from "./report-dates";

describe("getWeekRange", () => {
  it("starts Monday when the reference day is Sunday", () => {
    const sunday = new Date(2026, 11, 20, 15); // 20 Dec 2026 is a Sunday
    const range = getWeekRange(0, sunday);
    expect(range.start.getDay()).toBe(1);
    expect(range.start.getDate()).toBe(14);
    expect(range.end.getDay()).toBe(0);
    expect(range.key).toBe("2026-W51");
  });

  it("labels the current and previous week", () => {
    const wednesday = new Date(2026, 11, 23, 9);
    expect(getWeekRange(0, wednesday).label).toBe("This week");
    expect(getWeekRange(-1, wednesday).label).toBe("Last week");
  });
});

describe("getMonthRange", () => {
  it("covers the whole calendar month", () => {
    const range = getMonthRange(0, new Date(2026, 11, 23));
    expect(range.start).toEqual(new Date(2026, 11, 1));
    expect(range.end.getDate()).toBe(31);
    expect(range.key).toBe("2026-12");
    expect(range.label).toBe("This month");
  });
});

describe("parseReportCursor", () => {
  it("keeps a whole-number offset and ignores a broken cursor", () => {
    expect(parseReportCursor("-2")).toBe(-2);
    expect(parseReportCursor("0")).toBe(0);
    expect(parseReportCursor("foo")).toBe(0);
    expect(parseReportCursor("1.5")).toBe(0);
    expect(parseReportCursor(null)).toBe(0);
  });
});

describe("report period bounds", () => {
  it("opens year 2000 and rejects a year the calendar cannot represent", () => {
    expect(reportYearIsUsable(2000)).toBe(true);
    expect(reportYearIsUsable(2026)).toBe(true);
    expect(reportYearIsUsable(99)).toBe(true);
    expect(getYearRange(99).start.getFullYear()).toBe(99);
    expect(reportYearIsUsable(999999)).toBe(false);
  });

  it("keeps a broken year link off year 0", () => {
    expect(parseReportYear("2000")).toBe(2000);
    expect(parseReportYear("0")).toBe(0);
    expect(parseReportYear("foo")).toBeNull();
    expect(parseReportYear("999999")).toBeNull();
    expect(parseReportYear(null)).toBeNull();
  });

  it("keeps a week or month offset only when the range is a real date", () => {
    expect(reportOffsetIsUsable("week", -2)).toBe(true);
    expect(reportOffsetIsUsable("month", 0)).toBe(true);
  });
});

describe("getYearRange", () => {
  it("uses a stable year key", () => {
    const range = getYearRange(2025);
    expect(range.key).toBe("2025");
    expect(range.start.getFullYear()).toBe(2025);
    expect(range.start.getMonth()).toBe(0);
    expect(range.start.getDate()).toBe(1);
    expect(range.end.getMonth()).toBe(11);
    expect(range.end.getDate()).toBe(31);
  });
});

describe("eachDayOf", () => {
  it("includes both ends of the range", () => {
    const days = eachDayOf(getWeekRange(0, new Date(2026, 11, 23)));
    expect(days).toHaveLength(7);
    expect(days[0].getDay()).toBe(1);
    expect(days[6].getDay()).toBe(0);
  });
});

describe("rangeDayCount", () => {
  it("counts a week as seven local days", () => {
    expect(rangeDayCount(getWeekRange(0, new Date(2026, 11, 23)))).toBe(7);
  });

  it("still counts seven days when the week crosses a clock change", () => {
    const range = getWeekRange(0, new Date(2026, 2, 8, 12));
    expect(rangeDayCount(range)).toBe(7);
    if (range.start.getTimezoneOffset() !== range.end.getTimezoneOffset()) {
      const elapsedWeeks = (range.end.getTime() - range.start.getTime()) / (7 * 86_400_000);
      expect(elapsedWeeks).not.toBe(1);
    }
  });
});

describe("formatClockRange", () => {
  it("keeps a same-day range as clocks only", () => {
    const start = new Date(2026, 11, 15, 9, 0).getTime();
    const end = new Date(2026, 11, 15, 10, 30).getTime();
    expect(formatClockRange(start, end)).toBe("09:00 AM – 10:30 AM");
  });

  it("names the end day when the session finished later", () => {
    const start = new Date(2026, 11, 15, 9, 0).getTime();
    const end = new Date(2026, 11, 16, 10, 30).getTime();
    expect(formatClockRange(start, end)).toBe("09:00 AM – Dec 16, 10:30 AM");
  });
});
