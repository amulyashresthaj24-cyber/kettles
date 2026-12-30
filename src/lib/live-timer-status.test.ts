import { describe, expect, it } from "vitest";
import { liveTimerIsRunning, liveTimerStatusLabel } from "./live-timer-status";

describe("live timer status", () => {
  it("calls only a running clock running", () => {
    expect(liveTimerStatusLabel({ state: "running" })).toBe("Timer running");
    expect(liveTimerIsRunning({ state: "running" })).toBe(true);
  });

  it("does not call a paused or finishing clock running", () => {
    expect(liveTimerStatusLabel({ state: "paused" })).toBe("Timer paused");
    expect(liveTimerStatusLabel({ state: "finishing" })).toBe("Paused for review");
    expect(liveTimerIsRunning({ state: "paused" })).toBe(false);
    expect(liveTimerIsRunning({ state: "finishing" })).toBe(false);
    expect(liveTimerStatusLabel(undefined)).toBeNull();
  });
});
