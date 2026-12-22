import { describe, expect, it } from "vitest";
import { visitDraftText, visitReducer, visitSeconds, type Visit } from "./visit-draft";

const T0 = new Date(2026, 11, 22, 10, 0, 0).getTime();
const fresh: Visit = {
  status: "idle",
  task: "Avoiding an invoice",
  rate: 60,
  startedAt: null,
  resumedAt: null,
  bankedSeconds: 0,
  notes: [],
};

describe("landing page visit", () => {
  it("has nothing to print until the visitor presses start", () => {
    expect(visitDraftText(fresh, T0 + 600_000)).toBeNull();
    const noted = visitReducer(fresh, { type: "note", text: "Changed the rate" });
    expect(noted.notes).toEqual([]);
  });

  it("does not count time while paused", () => {
    let visit = visitReducer(fresh, { type: "start", at: T0 });
    visit = visitReducer(visit, { type: "pause", at: T0 + 60_000 });
    expect(visitSeconds(visit, T0 + 500_000)).toBe(60);
    visit = visitReducer(visit, { type: "start", at: T0 + 500_000 });
    expect(visitSeconds(visit, T0 + 530_000)).toBe(90);
    expect(visit.startedAt).toBe(T0);
  });

  it("starting twice does not restart the clock", () => {
    let visit = visitReducer(fresh, { type: "start", at: T0 });
    visit = visitReducer(visit, { type: "start", at: T0 + 30_000 });
    expect(visitSeconds(visit, T0 + 60_000)).toBe(60);
  });

  it("prints the app's draft with the visitor's rate and notes", () => {
    let visit = visitReducer(fresh, { type: "start", at: T0 });
    visit = visitReducer(visit, { type: "note", text: "Trimmed an idle gap" });
    visit = visitReducer(visit, { type: "note", text: "Trimmed an idle gap" });
    visit = visitReducer(visit, { type: "stop", at: T0 + 600_000 });
    const text = visitDraftText(visit, T0 + 600_000) ?? "";
    expect(text).toContain("INVOICE DRAFT");
    expect(text).toContain("10m · $60/hr · $10.00");
    expect(text).toContain("- Avoiding an invoice");
    expect(text.match(/Trimmed an idle gap/g)).toHaveLength(1);
    expect(text).toContain("This is a draft, not a tax invoice.");
  });
});
