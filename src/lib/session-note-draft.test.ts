import { describe, expect, it } from "vitest";
import { clearSessionNoteDraft, readSessionNoteDraft, writeSessionNoteDraft } from "./session-note-draft";

describe("session note draft", () => {
  it("keeps the typed note until it is cleared", () => {
    writeSessionNoteDraft("called the client");
    expect(readSessionNoteDraft()).toBe("called the client");
    clearSessionNoteDraft();
    expect(readSessionNoteDraft()).toBe("");
  });
});
