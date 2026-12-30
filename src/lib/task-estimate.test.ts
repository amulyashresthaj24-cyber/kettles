import { describe, expect, it } from "vitest";
import { parseEstimateMinutes } from "./task-estimate";

describe("parseEstimateMinutes", () => {
  it("clears a blank or zero estimate", () => {
    expect(parseEstimateMinutes("")).toEqual({ ok: true, value: null });
    expect(parseEstimateMinutes("  ")).toEqual({ ok: true, value: null });
    expect(parseEstimateMinutes("0")).toEqual({ ok: true, value: null });
  });

  it("refuses a negative or non-numeric estimate", () => {
    expect(parseEstimateMinutes("-5")).toEqual({ ok: false, error: "Estimate can't be negative" });
    expect(parseEstimateMinutes("soon")).toEqual({ ok: false, error: "Enter a number of minutes" });
  });

  it("rounds a positive estimate to whole minutes", () => {
    expect(parseEstimateMinutes("25")).toEqual({ ok: true, value: 25 });
    expect(parseEstimateMinutes("1.6")).toEqual({ ok: true, value: 2 });
  });
});
