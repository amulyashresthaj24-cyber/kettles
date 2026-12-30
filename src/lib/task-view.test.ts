import { describe, expect, it } from "vitest";
import {
  DEFAULT_TASK_VIEW,
  describeDue,
  groupTasks,
  isOverdueBefore,
  moveFocus,
  parseTaskView,
  rangeBetween,
  sortTasks,
} from "./task-view";
import type { Task } from "./types";

const task = (id: string, patch: Partial<Task> = {}): Task => ({
  id,
  title: id,
  urgency: "normal",
  status: "todo",
  createdAt: 1,
  ...patch,
});
const now = new Date(2026, 11, 22, 10);

describe("parseTaskView", () => {
  it("falls back on missing, broken or unknown values", () => {
    expect(parseTaskView(null)).toEqual(DEFAULT_TASK_VIEW);
    expect(parseTaskView("{nope")).toEqual(DEFAULT_TASK_VIEW);
    expect(parseTaskView("null")).toEqual(DEFAULT_TASK_VIEW);
    expect(parseTaskView('{"layout":"list","grouping":"toString","ordering":"due"}')).toEqual({
      layout: "list",
      grouping: "status",
      ordering: "due",
      showDone: true,
    });
  });
});

describe("describeDue", () => {
  it("names near days and marks overdue open work only", () => {
    expect(describeDue(task("a", { dateRange: "2026-12-22" }), now)).toEqual({ label: "Today", tone: "today" });
    expect(describeDue(task("a", { dateRange: "2026-12-23" }), now)?.label).toBe("Tomorrow");
    expect(describeDue(task("a", { dateRange: "2026-12-21" }), now)).toEqual({ label: "Yesterday", tone: "overdue" });
    expect(describeDue(task("a", { dateRange: "2026-12-01", status: "done" }), now)?.tone).toBe("later");
    expect(describeDue(task("a", { dateRange: "2027-01-05" }), now)?.label).toBe("Jan 5, 2027");
  });

  it("ignores legacy values that are not a day", () => {
    expect(describeDue(task("a"), now)).toBeNull();
    expect(describeDue(task("a", { dateRange: { dueDate: 1 } as unknown as string }), now)).toBeNull();
  });
});

describe("isOverdueBefore", () => {
  const windowStart = new Date(2026, 11, 22);

  it("marks only open work with a due day before the window", () => {
    expect(isOverdueBefore(task("a", { dateRange: "2026-12-21" }), windowStart)).toBe(true);
    expect(isOverdueBefore(task("a", { dateRange: "2026-12-22" }), windowStart)).toBe(false);
    expect(isOverdueBefore(task("a", { dateRange: "2026-12-21", status: "done" }), windowStart)).toBe(false);
  });

  it("does not treat an undated task as overdue", () => {
    expect(isOverdueBefore(task("a", { createdAt: new Date(2026, 10, 1).getTime() }), windowStart)).toBe(false);
  });
});

describe("groupTasks", () => {
  const tasks = [
    task("low", { urgency: "low", projectId: "p1" }),
    task("urgent", { urgency: "urgent", status: "doing", projectId: "gone" }),
    task("done", { status: "done", dateRange: "2026-12-20" }),
  ];
  const ids = (grouping: "status" | "priority" | "project" | "due" | "none", showDone = true) =>
    groupTasks(tasks, { grouping, ordering: "priority", showDone }, [{ id: "p1", name: "Web" }], now).map(
      (g) => [g.label, g.tasks.map((t) => t.id)]
    );

  it("drops empty groups and never loses a task", () => {
    expect(ids("status")).toEqual([["To Do", ["low"]], ["In Progress", ["urgent"]], ["Done", ["done"]]]);
    expect(ids("project")).toEqual([["Web", ["low"]], ["No project", ["urgent", "done"]]]);
    expect(ids("due")).toEqual([["Upcoming", ["done"]], ["No due date", ["urgent", "low"]]]);
    expect(ids("none")).toEqual([["All tasks", ["urgent", "done", "low"]]]);
  });

  it("can hide finished work", () => {
    expect(ids("status", false).map(([label]) => label)).toEqual(["To Do", "In Progress"]);
  });

  it("does not reorder the array it was given", () => {
    sortTasks(tasks, "title");
    expect(tasks.map((t) => t.id)).toEqual(["low", "urgent", "done"]);
  });
});

describe("moveFocus", () => {
  const board = [["a", "b", "c"], [], ["d"]];
  it("starts at the first row and stops at the edges", () => {
    expect(moveFocus(board, null, "down")).toBe("a");
    expect(moveFocus(board, "missing", "up")).toBe("a");
    expect(moveFocus(board, "a", "up")).toBe("a");
    expect(moveFocus(board, "c", "down")).toBe("c");
    expect(moveFocus([[]], null, "down")).toBeNull();
  });
  it("skips empty columns sideways and keeps the row where it can", () => {
    expect(moveFocus(board, "c", "right")).toBe("d");
    expect(moveFocus(board, "d", "left")).toBe("a");
    expect(moveFocus(board, "d", "right")).toBe("d");
  });
});

describe("sortTasks", () => {
  it("orders by due date, then priority, and leaves the input untouched", () => {
    const input = [
      task("later", { dateRange: "2026-12-24", urgency: "urgent" }),
      task("sooner-low", { dateRange: "2026-12-22", urgency: "low" }),
      task("sooner-high", { dateRange: "2026-12-22", urgency: "high" }),
    ];
    expect(sortTasks(input, "due").map((row) => row.id)).toEqual([
      "sooner-high",
      "sooner-low",
      "later",
    ]);
    expect(input.map((row) => row.id)).toEqual(["later", "sooner-low", "sooner-high"]);
  });

  it("orders by created time and title", () => {
    const input = [
      task("b", { title: "Beta", createdAt: 2 }),
      task("a", { title: "Alpha", createdAt: 1 }),
    ];
    expect(sortTasks(input, "created").map((row) => row.id)).toEqual(["b", "a"]);
    expect(sortTasks(input, "title").map((row) => row.id)).toEqual(["a", "b"]);
  });
});

describe("rangeBetween", () => {
  it("covers both directions", () => {
    expect(rangeBetween(["a", "b", "c", "d"], "c", "a")).toEqual(["a", "b", "c"]);
    expect(rangeBetween(["a", "b"], null, "b")).toEqual(["b"]);
    expect(rangeBetween(["a", "b"], "a", "zz")).toEqual([]);
  });
});
