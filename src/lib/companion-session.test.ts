import { describe, expect, it } from "vitest";
import {
  companionCanEnd,
  companionCanResume,
  companionCanStart,
  companionProjectBlocksStart,
  companionIsActiveSession,
  companionElapsedSeconds,
  companionEndPatch,
  companionPausePatch,
  companionResumePatch,
  companionSessionState,
  companionStartPayload,
} from "../../extension/shared/session-actions.js";

const startedAt = 1_700_000_000_000;

describe("companion timer writes", () => {
  it("counts a resumed stretch from resumedAt, not the original start", () => {
    const session = {
      state: "running",
      startedAt,
      resumedAt: startedAt + 120_000,
      durationSeconds: 60,
    };
    expect(companionElapsedSeconds(session, startedAt + 150_000)).toBe(90);
  });

  it("keeps startedAt when resuming and stamps the new stretch", () => {
    const session = {
      state: "paused",
      paused: true,
      startedAt,
      durationSeconds: 90,
      frozenAt: startedAt + 90_000,
      isDraft: false,
    };
    const patch = companionResumePatch(session, startedAt + 180_000);
    expect(patch).toEqual({
      paused: false,
      state: "running",
      resumedAt: startedAt + 180_000,
      frozenAt: null,
      endedAt: null,
      isDraft: false,
    });
    expect(patch).not.toHaveProperty("startedAt");
  });

  it("does not resume or end a timer waiting for review", () => {
    const session = { state: "finishing", paused: true, startedAt, durationSeconds: 90, taskId: "task-1" };
    expect(companionSessionState(session)).toBe("finishing");
    expect(companionCanResume(session)).toBe(false);
    expect(companionCanEnd(session)).toBe(false);
  });

  it("does not bank an unclassified draft from the extension", () => {
    const session = { state: "running", startedAt, durationSeconds: 0, isDraft: true, taskId: "" };
    expect(companionCanEnd(session)).toBe(false);
    expect(companionCanResume({ ...session, state: "paused", paused: true })).toBe(true);
  });

  it("does not resume or end while an idle gap is waiting", () => {
    const session = {
      state: "paused",
      paused: true,
      startedAt,
      durationSeconds: 40,
      taskId: "task-1",
      pendingIdleRecovery: { status: "pending" },
    };
    expect(companionCanResume(session)).toBe(false);
    expect(companionCanEnd(session)).toBe(false);
  });

  it("ends a paused classified timer at the pause, not at the later click", () => {
    const session = {
      state: "paused",
      paused: true,
      startedAt,
      durationSeconds: 90,
      frozenAt: startedAt + 90_000,
      taskId: "task-1",
      isDraft: false,
    };
    expect(companionEndPatch(session, startedAt + 300_000)).toMatchObject({
      state: "confirmed",
      endedAt: startedAt + 90_000,
      durationSeconds: 90,
      frozenAt: null,
    });
  });

  it("stamps a pause so a later end can keep that moment", () => {
    const session = { state: "running", startedAt, durationSeconds: 0 };
    expect(companionPausePatch(session, startedAt + 45_000)).toEqual({
      paused: true,
      state: "paused",
      durationSeconds: 45,
      frozenAt: startedAt + 45_000,
    });
  });

  it("keeps a live timer open when a leftover end time is still on the row", () => {
    const live = { state: "running", startedAt, durationSeconds: 0, endedAt: startedAt + 60_000 };
    expect(companionIsActiveSession(live)).toBe(true);
    expect(companionIsActiveSession({ state: "confirmed", endedAt: startedAt + 60_000 })).toBe(false);
    expect(companionIsActiveSession({ endedAt: startedAt + 60_000, isDraft: true })).toBe(false);
  });

  it("does not start a companion timer without a project", () => {
    expect(companionCanStart("")).toBe(false);
    expect(companionCanStart(undefined)).toBe(false);
    expect(companionCanStart("project-1")).toBe(true);
  });

  it("refuses a companion start when the fresh project is archived or gone", () => {
    expect(companionProjectBlocksStart({ archived: true })).toBe(true);
    expect(companionProjectBlocksStart({ status: "archived" })).toBe(true);
    expect(companionProjectBlocksStart(null)).toBe(true);
    expect(companionProjectBlocksStart({ status: "active" })).toBe(false);
  });

  it("starts a draft with a truthful timeline", () => {
    expect(companionStartPayload({ projectId: "project-1", billable: true, now: startedAt })).toMatchObject({
      projectId: "project-1",
      startedAt,
      isDraft: true,
      timelineVersion: 2,
    });
  });
});
