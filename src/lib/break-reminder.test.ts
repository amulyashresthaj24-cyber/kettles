import { describe, expect, it } from "vitest";
import { breakIntervalSeconds, shouldFireBreakReminder } from "./break-reminder";

describe("break reminders", () => {
  it("falls back to 45 minutes when the preference is missing or invalid", () => {
    expect(breakIntervalSeconds(undefined)).toBe(45 * 60);
    expect(breakIntervalSeconds(0)).toBe(45 * 60);
    expect(breakIntervalSeconds("nope")).toBe(45 * 60);
    expect(breakIntervalSeconds(25)).toBe(25 * 60);
  });

  it("does not fire in the first seconds of a running timer", () => {
    const interval = breakIntervalSeconds(45);
    expect(shouldFireBreakReminder(1, interval, 10_000, 0)).toBe(false);
    expect(shouldFireBreakReminder(2, interval, 10_000, 0)).toBe(false);
    expect(shouldFireBreakReminder(interval - 1, interval, 10_000, 0)).toBe(false);
  });

  it("fires on the interval and again after the next stretch", () => {
    const interval = breakIntervalSeconds(45);
    expect(shouldFireBreakReminder(interval, interval, 100_000, 0)).toBe(true);
    expect(shouldFireBreakReminder(interval + 1, interval, 100_000, 0)).toBe(true);
    expect(shouldFireBreakReminder(interval * 2, interval, 120_000, 100_000)).toBe(false);
    expect(shouldFireBreakReminder(interval * 2, interval, 180_000, 100_000)).toBe(true);
  });
});
