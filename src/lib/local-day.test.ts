import { describe, expect, it } from "vitest";
import {
  addLocalDaysSameClock,
  defaultTimeLogAnchor,
  lastHourInputs,
  localDayBounds,
  localDayEnd,
  localDayStart,
  localHourOfDay,
  nextLocalDaySameClock,
  rangeFromDateClocks,
  rollOvernightEnd,
} from "./local-day";

describe("localDayBounds", () => {
  it("starts at local midnight and ends at the next local midnight", () => {
    const afternoon = new Date(2026, 11, 23, 15, 30).getTime();
    const { start, end } = localDayBounds(afternoon);
    expect(start).toBe(new Date(2026, 11, 23).getTime());
    expect(end).toBe(new Date(2026, 11, 24).getTime());
    expect(localDayStart(afternoon)).toBe(start);
    expect(localDayEnd(afternoon)).toBe(end);
  });

  it("keeps a late-evening instant on the same local day", () => {
    const late = new Date(2026, 2, 8, 23, 30).getTime();
    const { start, end } = localDayBounds(late);
    expect(late).toBeGreaterThanOrEqual(start);
    expect(late).toBeLessThan(end);
    expect(new Date(end).getDate()).toBe(9);
  });

  it("does not treat a 24-hour offset as the next midnight on a DST day", () => {
    const start = new Date(2026, 2, 8).getTime();
    const nextMidnight = localDayEnd(start);
    const naive = start + 86_400_000;
    const hours = (nextMidnight - start) / 3_600_000;
    if (hours === 24) {
      expect(naive).toBe(nextMidnight);
      return;
    }
    expect(naive).not.toBe(nextMidnight);
    expect(hours === 23 || hours === 25).toBe(true);
  });
});

describe("localHourOfDay", () => {
  it("reads the wall clock, including the exclusive end of the day", () => {
    const start = new Date(2026, 11, 23).getTime();
    const end = new Date(2026, 11, 24).getTime();
    expect(localHourOfDay(start, start, end)).toBe(0);
    expect(localHourOfDay(new Date(2026, 11, 23, 9, 30).getTime(), start, end)).toBe(9.5);
    expect(localHourOfDay(end, start, end)).toBe(24);
  });

  it("places 9am on hour 9 even when the local day is not 24 hours", () => {
    const start = new Date(2026, 2, 8).getTime();
    const end = localDayEnd(start);
    const nine = new Date(2026, 2, 8, 9, 0).getTime();
    expect(localHourOfDay(nine, start, end)).toBe(9);
  });
});

describe("addLocalDaysSameClock", () => {
  it("keeps the wall clock seven local days later across a DST change", () => {
    const start = new Date(2026, 2, 5, 15, 30).getTime();
    const later = addLocalDaysSameClock(start, 7);
    expect(new Date(later).getDate()).toBe(12);
    expect(new Date(later).getHours()).toBe(15);
    expect(new Date(later).getMinutes()).toBe(30);
    const naive = start + 7 * 86_400_000;
    if (later !== naive) expect(later).not.toBe(naive);
  });
});

describe("rollOvernightEnd", () => {
  it("moves an earlier clock onto the next local calendar day", () => {
    const startedAt = new Date(2026, 2, 8, 23, 0).getTime();
    const endedAt = new Date(2026, 2, 8, 1, 0).getTime();
    const rolled = rollOvernightEnd(startedAt, endedAt);
    expect(rolled).toBe(nextLocalDaySameClock(endedAt));
    expect(new Date(rolled).getDate()).toBe(9);
    expect(new Date(rolled).getHours()).toBe(1);
    expect(rolled - startedAt).toBe(
      new Date(2026, 2, 9, 1, 0).getTime() - startedAt
    );
  });
});

describe("rangeFromDateClocks", () => {
  it("rolls an earlier end clock onto the next day when both dates match", () => {
    expect(rangeFromDateClocks("2026-12-15", "23:00", "2026-12-15", "01:00")).toEqual({
      startedAt: new Date(2026, 11, 15, 23, 0).getTime(),
      endedAt: new Date(2026, 11, 16, 1, 0).getTime(),
    });
  });

  it("keeps a later end date when the end clock is after the start clock", () => {
    expect(rangeFromDateClocks("2026-12-15", "09:00", "2026-12-16", "10:30")).toEqual({
      startedAt: new Date(2026, 11, 15, 9, 0).getTime(),
      endedAt: new Date(2026, 11, 16, 10, 30).getTime(),
    });
  });
});

describe("defaultTimeLogAnchor", () => {
  const start = new Date(2026, 10, 1).getTime();
  const end = new Date(2026, 10, 30, 23, 59, 59, 999).getTime();

  it("keeps today when today is inside the report period", () => {
    const now = new Date(2026, 10, 15, 14, 0).getTime();
    expect(defaultTimeLogAnchor(start, end, now)).toBe(now);
  });

  it("uses the last day of a past period", () => {
    const now = new Date(2026, 11, 2, 9, 0).getTime();
    expect(defaultTimeLogAnchor(start, end, now)).toBe(end);
  });

  it("uses the first day of a future period", () => {
    const now = new Date(2026, 9, 20, 9, 0).getTime();
    expect(defaultTimeLogAnchor(start, end, now)).toBe(start);
  });
});

describe("lastHourInputs", () => {
  it("keeps both clocks on today when the last hour stayed on today", () => {
    const now = new Date(2026, 11, 16, 14, 0).getTime();
    expect(lastHourInputs(now)).toEqual({
      date: "2026-12-16",
      endDate: "2026-12-16",
      from: "13:00",
      to: "14:00",
    });
    expect(rangeFromDateClocks("2026-12-16", "13:00", "2026-12-16", "14:00")).toEqual({
      startedAt: new Date(2026, 11, 16, 13, 0).getTime(),
      endedAt: now,
    });
  });

  it("starts yesterday when the last hour crossed midnight", () => {
    const now = new Date(2026, 11, 16, 0, 30).getTime();
    const hour = lastHourInputs(now);
    expect(hour).toEqual({
      date: "2026-12-15",
      endDate: "2026-12-16",
      from: "23:30",
      to: "00:30",
    });
    expect(rangeFromDateClocks(hour.date, hour.from, hour.endDate, hour.to)).toEqual({
      startedAt: new Date(2026, 11, 15, 23, 30).getTime(),
      endedAt: now,
    });
  });
});
