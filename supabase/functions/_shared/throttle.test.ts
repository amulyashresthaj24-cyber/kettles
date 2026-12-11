import { describe, expect, it } from "vitest";
import { MemoryThrottle } from "./throttle";

describe("MemoryThrottle", () => {
  it("blocks after the maximum failures inside the window", () => {
    let now = 0;
    const throttle = new MemoryThrottle(1000, 3, () => now);
    expect(throttle.allowed("a")).toBe(true);
    throttle.recordFailure("a");
    throttle.recordFailure("a");
    expect(throttle.allowed("a")).toBe(true);
    throttle.recordFailure("a");
    expect(throttle.allowed("a")).toBe(false);
  });

  it("allows again once the window has run out, and counts from 1", () => {
    let now = 0;
    const throttle = new MemoryThrottle(1000, 2, () => now);
    throttle.recordFailure("a");
    throttle.recordFailure("a");
    expect(throttle.allowed("a")).toBe(false);
    now = 1000;
    expect(throttle.allowed("a")).toBe(true);
    expect(throttle.recordFailure("a")).toBe(1);
  });

  it("keeps keys apart", () => {
    const throttle = new MemoryThrottle(1000, 1, () => 0);
    throttle.recordFailure("a");
    expect(throttle.allowed("a")).toBe(false);
    expect(throttle.allowed("b")).toBe(true);
  });
});
