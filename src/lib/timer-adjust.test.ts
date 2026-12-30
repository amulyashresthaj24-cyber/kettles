import { describe, expect, it } from "vitest";
import {
  boundsFromClockTimes,
  durationBetweenClockTimes,
  adjustedLogSeconds,
  finishWindowLabel,
  notesAfterStartShift,
  timeOnDay,
  workedSecondsBetweenClockTimes,
} from "./timer-adjust";

describe("durationBetweenClockTimes", () => {
  const day = new Date(2026, 11, 15, 18, 0, 0).getTime();

  it("measures a same-day span", () => {
    expect(durationBetweenClockTimes(day, "09:00", "10:30")).toBe(90 * 60);
  });

  it("rolls an overnight end onto the next day", () => {
    expect(durationBetweenClockTimes(day, "23:00", "01:00")).toBe(2 * 60 * 60);
  });

  it("keeps a later end day when the end clock is after the start clock", () => {
    const nextDay = new Date(2026, 11, 16, 10, 30, 0).getTime();
    expect(durationBetweenClockTimes(day, "09:00", "10:30", nextDay)).toBe(25.5 * 60 * 60);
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

describe("workedSecondsBetweenClockTimes", () => {
  it("subtracts the paused gap from the adjusted wall clock", () => {
    const startedAt = new Date(2026, 11, 15, 9, 0, 0).getTime();
    const frozenAt = new Date(2026, 11, 15, 9, 40, 0).getTime();
    // 20 minutes of work inside a 40-minute wall span.
    expect(
      workedSecondsBetweenClockTimes(
        { startedAt, durationSeconds: 20 * 60, frozenAt },
        "09:00",
        "09:40"
      )
    ).toBe(20 * 60);
  });

  it("keeps the wall clock when the timer never paused", () => {
    const startedAt = new Date(2026, 11, 15, 9, 0, 0).getTime();
    expect(
      workedSecondsBetweenClockTimes(
        { startedAt, durationSeconds: 90 * 60, frozenAt: startedAt + 90 * 60 * 1000 },
        "09:00",
        "10:30"
      )
    ).toBe(90 * 60);
  });

  it("keeps a session that ended the next morning after the start clock", () => {
    const startedAt = new Date(2026, 11, 15, 9, 0, 0).getTime();
    const frozenAt = new Date(2026, 11, 16, 10, 30, 0).getTime();
    expect(
      workedSecondsBetweenClockTimes(
        { startedAt, durationSeconds: 4 * 60 * 60, frozenAt },
        "09:00",
        "10:30"
      )
    ).toBe(4 * 60 * 60);
  });
});

describe("boundsFromClockTimes", () => {
  const day = new Date(2026, 11, 15, 18, 0, 0).getTime();

  it("keeps the adjusted start and end on the session day", () => {
    expect(boundsFromClockTimes(day, "09:30", "16:00")).toEqual({
      startedAt: new Date(2026, 11, 15, 9, 30, 0).getTime(),
      endedAt: new Date(2026, 11, 15, 16, 0, 0).getTime(),
    });
  });

  it("rolls an overnight end onto the next day", () => {
    expect(boundsFromClockTimes(day, "23:00", "01:00")).toEqual({
      startedAt: new Date(2026, 11, 15, 23, 0, 0).getTime(),
      endedAt: new Date(2026, 11, 16, 1, 0, 0).getTime(),
    });
  });

  it("keeps the original end day when the session already crossed midnight", () => {
    const endDay = new Date(2026, 11, 16, 10, 30, 0).getTime();
    expect(boundsFromClockTimes(day, "09:00", "10:30", endDay)).toEqual({
      startedAt: new Date(2026, 11, 15, 9, 0, 0).getTime(),
      endedAt: new Date(2026, 11, 16, 10, 30, 0).getTime(),
    });
  });

  it("rejects a blank or impossible clock", () => {
    expect(boundsFromClockTimes(day, "", "16:00")).toBeNull();
    expect(boundsFromClockTimes(day, "09:00", "09:00")).toBeNull();
    expect(boundsFromClockTimes(day, "25:00", "16:00")).toBeNull();
  });
});

describe("notesAfterStartShift", () => {
  it("keeps an elapsed note on the same wall clock when the start moves", () => {
    const previous = new Date(2026, 11, 15, 9, 0, 0).getTime();
    const next = new Date(2026, 11, 15, 9, 30, 0).getTime();
    expect(notesAfterStartShift([{ timestamp: 40 * 60, text: "called" }], previous, next)).toEqual([
      { timestamp: 10 * 60, text: "called" },
    ]);
  });

  it("leaves an epoch note stamp unchanged", () => {
    const previous = new Date(2026, 11, 15, 9, 0, 0).getTime();
    const stamp = previous + 10 * 60_000;
    expect(notesAfterStartShift([{ timestamp: stamp }], previous, previous + 30 * 60_000)).toEqual([
      { timestamp: stamp },
    ]);
  });
});

describe("adjustedLogSeconds", () => {
  it("uses the typed minutes when they fit the clock window", () => {
    expect(adjustedLogSeconds("45", 60 * 60, 60 * 60)).toBe(45 * 60);
  });

  it("falls back to the clock span when minutes are blank", () => {
    expect(adjustedLogSeconds("", 30 * 60, 40 * 60)).toBe(30 * 60);
  });

  it("refuses minutes longer than Started to Ended", () => {
    expect(adjustedLogSeconds("90", 30 * 60, 30 * 60)).toBeNull();
  });
});

describe("finishWindowLabel", () => {
  it("says Today when the whole window is today", () => {
    const start = new Date(2026, 11, 15, 9, 0, 0).getTime();
    const end = new Date(2026, 11, 15, 17, 0, 0).getTime();
    expect(finishWindowLabel(start, end, end)).toBe("Today");
  });

  it("names both days when the session crossed midnight", () => {
    const start = new Date(2026, 11, 15, 23, 0, 0).getTime();
    const end = new Date(2026, 11, 16, 1, 0, 0).getTime();
    expect(finishWindowLabel(start, end, end)).toBe("Dec 15 – Dec 16");
  });

  it("names the day when the session was not today", () => {
    const start = new Date(2026, 11, 14, 9, 0, 0).getTime();
    const end = new Date(2026, 11, 14, 10, 0, 0).getTime();
    const now = new Date(2026, 11, 15, 10, 0, 0).getTime();
    expect(finishWindowLabel(start, end, now)).toBe("Dec 14");
  });
});
