import { describe, expect, it } from "vitest";
import { isTaskCompletedOnDay, isTaskOnDay, normalizeDueDay, taskDateTimestamp, taskHasDueDay } from "./task-dates";
import type { Task } from "./types";

function task(partial: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Write",
    urgency: "normal",
    status: "todo",
    createdAt: Date.UTC(2026, 8, 1, 8),
    ...partial,
  };
}

describe("taskHasDueDay", () => {
  it("treats a due day as date-only, not a clock time", () => {
    expect(taskHasDueDay({ dateRange: "2026-09-10" })).toBe(true);
    expect(taskHasDueDay({ dateRange: undefined })).toBe(false);
  });
});

describe("taskDateTimestamp", () => {
  it("prefers the due date at local noon", () => {
    const ts = taskDateTimestamp(task({ dateRange: "2026-09-10", completedAt: 1 }));
    expect(ts).toBe(new Date("2026-09-10T12:00:00").getTime());
  });

  it("falls back to completedAt, then createdAt", () => {
    expect(taskDateTimestamp(task({ completedAt: 50, createdAt: 10 }))).toBe(50);
    expect(taskDateTimestamp(task({ createdAt: 10 }))).toBe(10);
  });

  it("ignores an unparseable due date", () => {
    expect(taskDateTimestamp(task({ dateRange: "not-a-date", createdAt: 10 }))).toBe(10);
  });

  it("trims a due day so calendar placement matches the task list", () => {
    const ts = taskDateTimestamp(task({ dateRange: "2026-09-10 ", createdAt: 10 }));
    expect(ts).toBe(new Date("2026-09-10T12:00:00").getTime());
  });

  it("places a legacy instant on the local calendar day", () => {
    const instant = new Date(2026, 8, 15, 20, 30).toISOString();
    expect(normalizeDueDay(instant)).toBe("2026-09-15");
    expect(taskDateTimestamp(task({ dateRange: instant, createdAt: 10 }))).toBe(
      new Date("2026-09-15T12:00:00").getTime()
    );
  });
});

describe("isTaskOnDay", () => {
  it("uses a half-open local day", () => {
    const start = new Date(2026, 8, 10).getTime();
    const end = new Date(2026, 8, 11).getTime();
    expect(isTaskOnDay(task({ dateRange: "2026-09-10" }), start, end)).toBe(true);
    expect(isTaskOnDay(task({ dateRange: "2026-09-11" }), start, end)).toBe(false);
  });
});

describe("isTaskCompletedOnDay", () => {
  const start = new Date(2026, 8, 10).getTime();
  const end = new Date(2026, 8, 11).getTime();

  it("counts a task finished today even when it was due earlier", () => {
    expect(
      isTaskCompletedOnDay(
        task({ status: "done", dateRange: "2026-09-09", completedAt: start + 3_600_000 }),
        start,
        end
      )
    ).toBe(true);
  });

  it("does not count a task finished yesterday just because it was due today", () => {
    expect(
      isTaskCompletedOnDay(
        task({ status: "done", dateRange: "2026-09-10", completedAt: start - 1 }),
        start,
        end
      )
    ).toBe(false);
  });
});
