import { describe, expect, it } from "vitest";
import { remindersDueBetween } from "./reminders";
import type { PetCustomReminder } from "./types";

const reminder = (partial: Partial<PetCustomReminder> & Pick<PetCustomReminder, "time">): PetCustomReminder => ({
  id: partial.id ?? "r1",
  text: partial.text ?? "Stand up",
  time: partial.time,
  active: partial.active ?? true,
  days: partial.days,
});

describe("remindersDueBetween", () => {
  it("fires a reminder whose minute was skipped while the window was hidden", () => {
    const atNine = new Date(2026, 11, 23, 9, 0, 0, 0).getTime();
    const later = new Date(2026, 11, 23, 9, 5, 0, 0).getTime();
    expect(remindersDueBetween([reminder({ time: "09:00" })], atNine - 1, later)).toEqual([
      reminder({ time: "09:00" }),
    ]);
  });

  it("does not replay a reminder from before the watch window", () => {
    const atNine = new Date(2026, 11, 23, 9, 0, 0, 0).getTime();
    expect(remindersDueBetween([reminder({ time: "09:00" })], atNine, atNine + 60_000)).toEqual([]);
  });

  it("honours the weekday list", () => {
    // 23 Dec 2026 is a Wednesday.
    const from = new Date(2026, 11, 23, 8, 59, 0, 0).getTime();
    const to = new Date(2026, 11, 23, 9, 1, 0, 0).getTime();
    expect(remindersDueBetween([reminder({ time: "09:00", days: [1] })], from, to)).toEqual([]);
    expect(remindersDueBetween([reminder({ time: "09:00", days: [3] })], from, to)).toHaveLength(1);
  });
});
