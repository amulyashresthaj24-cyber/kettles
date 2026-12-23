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

  it("keeps an overnight span on the wall clock across a daylight-saving change", () => {
    const spring = new Date(2026, 2, 8, 12, 0, 0).getTime();
    const fall = new Date(2026, 10, 1, 12, 0, 0).getTime();
    // 23:00 to 01:00 is two wall-clock hours. Adding 24 hours to the end
    // lands on 02:00 after a spring-forward and 00:00 after a fall-back.
    expect(durationBetweenClockTimes(spring, "23:00", "01:00")).toBe(2 * 60 * 60);
    expect(durationBetweenClockTimes(fall, "23:00", "01:00")).toBe(2 * 60 * 60);
  });

  it("anchors the clock to the session start day, not today", () => {
    const startDay = new Date(2026, 11, 14, 22, 0, 0).getTime();
    expect(timeOnDay(startDay, "22:15")).toBe(new Date(2026, 11, 14, 22, 15, 0).getTime());
  });
});
