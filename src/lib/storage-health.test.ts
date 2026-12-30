import { describe, expect, it } from "vitest";
import {
  getStorageHealth,
  isQuotaError,
  reportStorageWrite,
  subscribeStorageHealth,
} from "./storage-health";

describe("storage health", () => {
  it("notifies subscribers only when the health changes", () => {
    reportStorageWrite(true);
    const seen: string[] = [];
    const stop = subscribeStorageHealth((health) => seen.push(health));
    reportStorageWrite(true);
    reportStorageWrite(false);
    reportStorageWrite(false);
    reportStorageWrite(true);
    stop();
    reportStorageWrite(false);
    expect(seen).toEqual(["full", "ok"]);
    expect(getStorageHealth()).toBe("full");
    reportStorageWrite(true);
  });

  it("recognises quota errors from the browser", () => {
    const quota = new Error("full");
    quota.name = "QuotaExceededError";
    expect(isQuotaError(quota)).toBe(true);
    expect(isQuotaError(new Error("nope"))).toBe(false);
    expect(isQuotaError("QuotaExceededError")).toBe(false);
  });
});
