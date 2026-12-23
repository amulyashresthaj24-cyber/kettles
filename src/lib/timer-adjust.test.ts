import { describe, expect, it } from "vitest";
import { durationBetweenClockTimes, timeOnDay } from "./timer-adjust";

describe("durationBetweenClockTimes", () => {
  const day = new Date(2026, 11, 15, 18, 0, 0).getTime();

  it("measures a same-day span", () => {
    expect(durationBetweenClockTimes(day, "09:00", "10:30")).toBe(90 * 60);
  });

  it("rolls an overnight end onto the next day", () => {
    expect(durationBetweenClockTimes(day, "23:00", "01:00")).toBe(2 * 60 * 60);
  });

  it("anchors the clock to the session start day, not today", () => {
    const startDay = new Date(2026, 11, 14, 22, 0, 0).getTime();
    expect(timeOnDay(startDay, "22:15")).toBe(new Date(2026, 11, 14, 22, 15, 0).getTime());
  });
});
