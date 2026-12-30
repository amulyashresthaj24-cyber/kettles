import { describe, expect, it } from "vitest";
import { buildReminder, localDateKey } from "../../extension/shared/reminders.js";

const settings = {
  notificationsEnabled: true,
  noActiveSessionEnabled: true,
  longRunningSessionEnabled: false,
  tagMismatchEnabled: false,
  workdayStart: "09:00",
  workdayEnd: "18:00",
  lastNoActiveSessionDate: "",
};

const idle = { activeSession: null, activeTask: null, activeProject: null };

describe("companion no-timer reminder", () => {
  it("stamps the local calendar day, not the UTC day", () => {
    const afternoon = new Date(2026, 11, 23, 15, 30);
    expect(localDateKey(afternoon)).toBe("2026-12-23");
  });

  it("does not notify again later the same local day after UTC midnight", () => {
    const previous = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      // 15:30 and 16:30 Pacific on 23 Dec. UTC midnight falls between them.
      const beforeUtcMidnight = new Date("2026-12-23T23:30:00.000Z");
      const afterUtcMidnight = new Date("2026-12-24T00:30:00.000Z");
      expect(beforeUtcMidnight.getHours()).toBe(15);
      expect(afterUtcMidnight.getHours()).toBe(16);
      expect(localDateKey(beforeUtcMidnight)).toBe("2026-12-23");
      expect(localDateKey(afterUtcMidnight)).toBe("2026-12-23");
      expect(beforeUtcMidnight.toISOString().slice(0, 10)).not.toBe(afterUtcMidnight.toISOString().slice(0, 10));

      const first = buildReminder(settings, idle, beforeUtcMidnight);
      expect(first?.kind).toBe("no-active-session");
      expect(first?.patch.lastNoActiveSessionDate).toBe("2026-12-23");

      const second = buildReminder(
        { ...settings, lastNoActiveSessionDate: first?.patch.lastNoActiveSessionDate },
        idle,
        afterUtcMidnight
      );
      expect(second).toBeNull();
    } finally {
      if (previous === undefined) delete process.env.TZ;
      else process.env.TZ = previous;
    }
  });
});
