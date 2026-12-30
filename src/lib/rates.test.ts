import { describe, expect, it } from "vitest";
import {
  describeRate,
  earningsCents,
  formatHourlyRate,
  MAX_HOURLY_RATE,
  parseBudgetInput,
  parseRateInput,
  resolveHourlyRate,
} from "./rates";

describe("resolveHourlyRate", () => {
  it("prefers the project rate over the client rate", () => {
    expect(resolveHourlyRate({ hourlyRate: 120 }, { hourlyRate: 80, name: "Acme" })).toEqual({
      dollarsPerHour: 120,
      source: "project",
    });
  });

  it("inherits the client rate when the project has none", () => {
    expect(resolveHourlyRate({ hourlyRate: null }, { hourlyRate: 80, name: "Acme" })).toEqual({
      dollarsPerHour: 80,
      source: "client",
      inheritedFrom: "Acme",
    });
  });

  it("treats zero, negative and junk as no rate", () => {
    expect(resolveHourlyRate({ hourlyRate: 0 }, { hourlyRate: -5 })).toEqual({
      dollarsPerHour: 0,
      source: "none",
    });
    expect(resolveHourlyRate({ hourlyRate: "nope" as never }, null).source).toBe("none");
  });
});

describe("earningsCents", () => {
  it("rounds half-hour work at a whole-dollar rate", () => {
    expect(earningsCents(1800, 100, true)).toBe(5000);
  });

  it("earns nothing when the session is not billable or the rate is unset", () => {
    expect(earningsCents(3600, 100, false)).toBe(0);
    expect(earningsCents(3600, 0, true)).toBe(0);
    expect(earningsCents(0, 100, true)).toBe(0);
  });
});

describe("parseRateInput", () => {
  it("clears a blank or zero rate", () => {
    expect(parseRateInput("")).toEqual({ ok: true, value: null });
    expect(parseRateInput("  ")).toEqual({ ok: true, value: null });
    expect(parseRateInput("0")).toEqual({ ok: true, value: null });
  });

  it("rejects junk, negatives and rates above the cap", () => {
    expect(parseRateInput("abc").ok).toBe(false);
    expect(parseRateInput("-1").ok).toBe(false);
    expect(parseRateInput(String(MAX_HOURLY_RATE + 1)).ok).toBe(false);
  });

  it("rounds to cents and accepts the cap", () => {
    expect(parseRateInput("99.999")).toEqual({ ok: true, value: 100 });
    expect(parseRateInput(String(MAX_HOURLY_RATE))).toEqual({ ok: true, value: MAX_HOURLY_RATE });
  });
});

describe("parseBudgetInput", () => {
  it("clears a blank or zero budget", () => {
    expect(parseBudgetInput("")).toEqual({ ok: true, value: null });
    expect(parseBudgetInput("0")).toEqual({ ok: true, value: null });
  });

  it("rejects junk and a negative budget", () => {
    expect(parseBudgetInput("abc").ok).toBe(false);
    expect(parseBudgetInput("-1").ok).toBe(false);
  });

  it("rounds a positive budget to cents", () => {
    expect(parseBudgetInput("1500.555")).toEqual({ ok: true, value: 1500.56 });
  });
});

describe("rate labels", () => {
  it("prints whole dollars without trailing cents", () => {
    expect(formatHourlyRate(100)).toBe("$100/hr");
    expect(formatHourlyRate(99.5)).toBe("$99.50/hr");
  });

  it("names the inherited client", () => {
    expect(describeRate({ dollarsPerHour: 80, source: "client", inheritedFrom: "Acme" })).toBe(
      "$80/hr from Acme"
    );
    expect(describeRate({ dollarsPerHour: 0, source: "none" })).toBe("No rate set");
  });
});
