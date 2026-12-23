import { describe, expect, it } from "vitest";
import { isTaskOnDay, taskDateTimestamp } from "./task-dates";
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
});

describe("isTaskOnDay", () => {
  it("uses a half-open local day", () => {
    const start = new Date(2026, 8, 10).getTime();
    const end = new Date(2026, 8, 11).getTime();
    expect(isTaskOnDay(task({ dateRange: "2026-09-10" }), start, end)).toBe(true);
    expect(isTaskOnDay(task({ dateRange: "2026-09-11" }), start, end)).toBe(false);
  });
});
