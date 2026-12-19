import { describe, expect, it } from "vitest";
import {
  TOAST_ACTION_MS,
  TOAST_DEFAULT_MS,
  TOAST_ERROR_MS,
  TOAST_WARNING_MS,
  toastDurationMs,
  toastIsUrgent,
} from "./toast";

describe("toastDurationMs", () => {
  it("keeps an explicit duration from the caller", () => {
    expect(toastDurationMs({ durationMs: 15000, tone: "info" })).toBe(15000);
    expect(toastDurationMs({ durationMs: 0, tone: "error", hasAction: true })).toBe(0);
  });

  it("uses 4s for ordinary confirmations", () => {
    expect(toastDurationMs({ tone: "success" })).toBe(TOAST_DEFAULT_MS);
    expect(toastDurationMs({ tone: "info" })).toBe(TOAST_DEFAULT_MS);
  });

  it("holds warnings, errors, and actions longer", () => {
    expect(toastDurationMs({ tone: "warning" })).toBe(TOAST_WARNING_MS);
    expect(toastDurationMs({ tone: "error" })).toBe(TOAST_ERROR_MS);
    expect(toastDurationMs({ tone: "success", hasAction: true })).toBe(TOAST_ACTION_MS);
  });
});

describe("toastIsUrgent", () => {
  it("treats warning and error as urgent", () => {
    expect(toastIsUrgent("warning")).toBe(true);
    expect(toastIsUrgent("error")).toBe(true);
    expect(toastIsUrgent("success")).toBe(false);
    expect(toastIsUrgent("info")).toBe(false);
  });
});
