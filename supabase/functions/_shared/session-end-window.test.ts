import { describe, expect, it } from "vitest";
import {
  SESSION_ENDED_AT_MISSING,
  SESSION_OPEN_OR,
  missingEndInWindow,
  sessionRowIsOpen,
  sessionUpdateOpensTimer,
  sessionEndedInWindowOr,
  sessionEndedSinceOr,
} from "./session-end-window";

describe("session end window filters", () => {
  it("matches a column window, a missing column, and a JSONB end", () => {
    const filter = sessionEndedInWindowOr(
      "2026-03-01T00:00:00.000Z",
      "2026-03-31T23:59:59.999Z",
      Date.UTC(2026, 2, 1),
      Date.UTC(2026, 3, 1) - 1
    );
    expect(filter).toContain("ended_at.gte.2026-03-01T00:00:00.000Z");
    expect(filter).not.toContain("ended_at.is.null");
    expect(filter).toContain(`data->endedAt.gte.${Date.UTC(2026, 2, 1)}`);
    expect(filter).toContain("data->>endedAt.gte.2026-03-01T00:00:00.000Z");
  });

  it("matches a column or JSONB end on or after the start", () => {
    const filter = sessionEndedSinceOr("2026-03-01T00:00:00.000Z", Date.UTC(2026, 2, 1));
    expect(filter).toContain("ended_at.gte.2026-03-01T00:00:00.000Z");
    expect(filter).not.toContain("ended_at.is.null");
    expect(filter).toContain(`data->endedAt.gte.${Date.UTC(2026, 2, 1)}`);
    expect(filter).toContain("data->>endedAt.gte.2026-03-01T00:00:00.000Z");
  });

  it("keeps a separate filter for rows whose end column is empty", () => {
    expect(SESSION_ENDED_AT_MISSING).toBe("ended_at.is.null");
  });

  it("treats a live state as open even when the end column is set", () => {
    expect(SESSION_OPEN_OR).toContain("data->>state.eq.running");
    expect(SESSION_OPEN_OR).toContain("data->>state.eq.paused");
    expect(SESSION_OPEN_OR).toContain("data->>state.eq.finishing");
    expect(SESSION_OPEN_OR).toContain("and(ended_at.is.null,data->>state.is.null)");
    expect(SESSION_OPEN_OR).not.toBe("ended_at.is.null,data->>state.eq.running,data->>state.eq.paused,data->>state.eq.finishing");
  });

  it("does not treat a saved draft or confirmed hours as an open timer", () => {
    expect(sessionRowIsOpen({ ended_at: null, data: { state: "draft" } })).toBe(false);
    expect(sessionRowIsOpen({ ended_at: null, data: { state: "confirmed" } })).toBe(false);
    expect(sessionRowIsOpen({ ended_at: "2026-03-01T00:00:00.000Z", data: { state: "running" } })).toBe(true);
    expect(sessionRowIsOpen({ ended_at: null, data: {} })).toBe(true);
  });

  it("treats reviewing a saved draft as opening a timer even when the end is already empty", () => {
    expect(sessionUpdateOpensTimer({ ended_at: null, data: { state: "draft" } }, "finishing")).toBe(true);
    expect(sessionUpdateOpensTimer({ ended_at: null, data: { state: "draft" } }, "draft")).toBe(false);
    expect(sessionUpdateOpensTimer({ ended_at: null, data: { state: "paused" } }, "running")).toBe(false);
    expect(
      sessionUpdateOpensTimer({ ended_at: "2026-03-01T00:00:00.000Z", data: { state: "running" } }, "running")
    ).toBe(false);
  });

  it("keeps a JSONB-only end only when the repaired time falls in the window", () => {
    expect(missingEndInWindow("2026-03-15T12:00:00.000Z", "2026-03-01T00:00:00.000Z", "2026-03-31T23:59:59.999Z")).toBe(true);
    expect(missingEndInWindow("2026-02-01T12:00:00.000Z", "2026-03-01T00:00:00.000Z", "2026-03-31T23:59:59.999Z")).toBe(false);
    expect(missingEndInWindow(null, "2026-03-01T00:00:00.000Z", "2026-03-31T23:59:59.999Z")).toBe(false);
  });
});
