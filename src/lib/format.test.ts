import { describe, expect, it } from "vitest";
import { accountDisplayName, formatCurrency, formatDuration, formatHMS, formatMinSec, formatMSS, noteElapsedSeconds, uid } from "./format";

describe("duration formatting", () => {
  it("clamps negatives and pads clocks", () => {
    expect(formatHMS(-5)).toBe("00:00:00");
    expect(formatHMS(3661)).toBe("01:01:01");
    expect(formatMSS(75)).toBe("01:15");
  });

  it("prints compact minute labels", () => {
    expect(formatMinSec(9)).toBe("9s");
    expect(formatMinSec(120)).toBe("2m");
    expect(formatMinSec(125)).toBe("2m 5s");
    expect(formatDuration(90)).toBe("1m");
    expect(formatDuration(3600)).toBe("1h");
    expect(formatDuration(5400)).toBe("1h 30m");
  });
});

describe("noteElapsedSeconds", () => {
  it("keeps elapsed-second stamps and repairs wall-clock note times", () => {
    const startedAt = Date.UTC(2026, 8, 20, 10);
    expect(noteElapsedSeconds(90, startedAt)).toBe(90);
    expect(noteElapsedSeconds(startedAt, startedAt)).toBe(0);
    expect(noteElapsedSeconds(startedAt + 90_000, startedAt)).toBe(90);
  });
});

describe("formatCurrency", () => {
  it("treats the input as cents", () => {
    expect(formatCurrency(1999)).toBe("$19.99");
  });
});

describe("uid", () => {
  it("stays shorter than a server uuid so local rows are distinguishable", () => {
    expect(uid().length).toBeLessThan(20);
  });
});

describe("accountDisplayName", () => {
  it("prefers the profile name saved during onboarding", () => {
    expect(accountDisplayName("ada", "Ada Lovelace")).toBe("Ada Lovelace");
    expect(accountDisplayName("ada", "")).toBe("ada");
    expect(accountDisplayName(null, null)).toBe("");
  });
});
