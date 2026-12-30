import { describe, expect, it } from "vitest";
import { trayTimerAction, trayTimerState } from "./tray-timer";

describe("tray timer state", () => {
  it("treats a missing session as idle", () => {
    expect(trayTimerState(undefined)).toBe("idle");
    expect(trayTimerAction("idle")).toBe("open");
  });

  it("keeps a finishing session off the paused Resume action", () => {
    expect(trayTimerState({ state: "finishing", paused: true })).toBe("finishing");
    expect(trayTimerAction("finishing")).toBe("open");
  });

  it("pauses a running timer and resumes a paused one", () => {
    expect(trayTimerState({ state: "running", paused: false })).toBe("running");
    expect(trayTimerAction("running")).toBe("pause");
    expect(trayTimerState({ state: "paused", paused: true })).toBe("paused");
    expect(trayTimerAction("paused")).toBe("resume");
  });
});
