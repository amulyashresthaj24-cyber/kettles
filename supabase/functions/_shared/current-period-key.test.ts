import { describe, expect, it } from "vitest";
import { currentPeriodKey } from "./current-period-key";

describe("currentPeriodKey", () => {
  it("uses the owner timezone, not UTC, near midnight", () => {
    const now = Date.UTC(2026, 11, 31, 23, 30);
    expect(currentPeriodKey("month", "UTC", now)).toBe("2026-12");
    expect(currentPeriodKey("month", "Asia/Kathmandu", now)).toBe("2027-01");
    expect(currentPeriodKey("year", "Asia/Kathmandu", now)).toBe("2027");
  });

  it("uses ISO weeks that start on Monday", () => {
    // Thursday 1 Jan 2026 is ISO week 1 of 2026.
    const now = Date.UTC(2026, 0, 1, 12, 0);
    expect(currentPeriodKey("week", "UTC", now)).toBe("2026-W01");
  });
});
