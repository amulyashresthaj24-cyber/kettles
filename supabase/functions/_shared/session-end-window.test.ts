import { describe, expect, it } from "vitest";
import { SESSION_ENDED_AT_MISSING, sessionEndedInWindowOr, sessionEndedSinceOr } from "./session-end-window";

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
});
