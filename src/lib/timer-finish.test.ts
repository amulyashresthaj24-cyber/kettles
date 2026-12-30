import { describe, expect, it } from "vitest";
import { canLogClassifiedTimer, classifiedTimerTaskTitle } from "./timer-finish";

describe("classified timer finish", () => {
  it("lets a classified timer log after its task row is gone", () => {
    expect(canLogClassifiedTimer({ id: "session-1" }, false)).toBe(true);
  });

  it("still requires a task before an unclassified draft can be logged", () => {
    expect(canLogClassifiedTimer({ id: "session-1" }, true)).toBe(false);
    expect(canLogClassifiedTimer(undefined, false)).toBe(false);
  });

  it("falls back to Untitled task when the task row is gone", () => {
    expect(classifiedTimerTaskTitle(undefined)).toBe("Untitled task");
    expect(classifiedTimerTaskTitle({ title: "  " })).toBe("Untitled task");
    expect(classifiedTimerTaskTitle({ title: "Ship it" })).toBe("Ship it");
  });
});
