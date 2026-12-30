import { describe, expect, it } from "vitest";
import {
  DRAFT_TTL_MS,
  draftExpiresAt,
  draftReferenceTime,
  isAgentTrackingEnabled,
  isExpiredDraft,
} from "./draft-sessions";
import type { Session } from "./types";

const T0 = 1_700_000_000_000;

function draft(partial: Partial<Session> = {}): Session {
  return {
    id: "draft-1",
    taskId: "",
    projectId: "",
    billable: false,
    startedAt: T0,
    durationSeconds: 600,
    paused: true,
    state: "draft",
    isDraft: true,
    notes: [],
    ...partial,
  };
}

describe("draft expiry", () => {
  it("anchors expiry on frozenAt, then endedAt, then startedAt", () => {
    expect(draftReferenceTime(draft({ frozenAt: T0 + 10, endedAt: T0 + 5 }))).toBe(T0 + 10);
    expect(draftReferenceTime(draft({ endedAt: T0 + 5 }))).toBe(T0 + 5);
    expect(draftReferenceTime(draft())).toBe(T0);
    expect(draftExpiresAt(draft())).toBe(T0 + DRAFT_TTL_MS);
  });

  it("expires a finished draft that never stored a state", () => {
    const session = draft({ state: undefined, endedAt: T0, frozenAt: undefined });
    expect(isExpiredDraft(session, T0 + DRAFT_TTL_MS)).toBe(true);
  });

  it("expires a banked draft at seven days and not before", () => {
    const session = draft({ frozenAt: T0 });
    expect(isExpiredDraft(session, T0 + DRAFT_TTL_MS - 1)).toBe(false);
    expect(isExpiredDraft(session, T0 + DRAFT_TTL_MS)).toBe(true);
  });

  it("does not expire a live unclassified timer or a confirmed session", () => {
    expect(isExpiredDraft(draft({ state: "running", paused: false }), T0 + DRAFT_TTL_MS + 1)).toBe(false);
    expect(isExpiredDraft(draft({ state: "confirmed", endedAt: T0 }), T0 + DRAFT_TTL_MS + 1)).toBe(false);
  });
});

describe("agent tracking preference", () => {
  it("defaults on and turns off only when the preference is false", () => {
    expect(isAgentTrackingEnabled(undefined)).toBe(true);
    expect(isAgentTrackingEnabled({})).toBe(true);
    expect(isAgentTrackingEnabled({ agentTrackingEnabled: true })).toBe(true);
    expect(isAgentTrackingEnabled({ agentTrackingEnabled: false })).toBe(false);
  });
});
