import { describe, expect, it } from "vitest";
import { currentPeriodKey, resolveSharePeriod, shiftPeriodKey, zonedLocalToUtcMs } from "./share-period";

describe("zonedLocalToUtcMs", () => {
  it("maps a New York winter morning to UTC", () => {
    const ms = zonedLocalToUtcMs(2026, 1, 15, 9, 0, 0, 0, "America/New_York");
    expect(new Date(ms).toISOString()).toBe("2026-01-15T14:00:00.000Z");
  });

  it("accounts for the spring DST jump", () => {
    // 8 Mar 2026 is the US spring-forward day. 03:30 local does not exist;
    // 01:30 is still EST and 03:30 requested lands after the jump.
    const before = zonedLocalToUtcMs(2026, 3, 8, 1, 30, 0, 0, "America/New_York");
    const after = zonedLocalToUtcMs(2026, 3, 8, 3, 30, 0, 0, "America/New_York");
    expect(new Date(before).toISOString()).toBe("2026-03-08T06:30:00.000Z");
    expect(new Date(after).toISOString()).toBe("2026-03-08T07:30:00.000Z");
  });
});

describe("resolveSharePeriod", () => {
  it("opens a month at local midnight in the owner timezone", () => {
    const range = resolveSharePeriod("month", "2026-07", "Asia/Kathmandu");
    expect(range).not.toBeNull();
    expect(range!.key).toBe("2026-07");
    expect(new Date(range!.startMs).toISOString()).toBe("2026-06-30T18:15:00.000Z");
  });

  it("rejects a malformed key", () => {
    expect(resolveSharePeriod("week", "2026-07", "UTC")).toBeNull();
    expect(resolveSharePeriod("month", "2026-13", "UTC")).toBeNull();
  });
});

describe("shiftPeriodKey", () => {
  it("moves a week across the spring daylight-saving change", () => {
    expect(shiftPeriodKey("week", "2026-W10", 1, "America/New_York")).toBe("2026-W11");
    expect(shiftPeriodKey("week", "2026-W11", -1, "America/New_York")).toBe("2026-W10");
  });

  it("moves a week across the fall daylight-saving change", () => {
    expect(shiftPeriodKey("week", "2026-W44", 1, "America/New_York")).toBe("2026-W45");
    expect(shiftPeriodKey("week", "2026-W45", -1, "America/New_York")).toBe("2026-W44");
  });
});

describe("currentPeriodKey", () => {
  it("uses the owner timezone, not UTC, near midnight", () => {
    // 23:30 UTC on 31 Dec is already 1 Jan in Kathmandu (UTC+5:45).
    const now = Date.UTC(2026, 11, 31, 23, 30);
    expect(currentPeriodKey("month", "UTC", now)).toBe("2026-12");
    expect(currentPeriodKey("month", "Asia/Kathmandu", now)).toBe("2027-01");
  });
});
