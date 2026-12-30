import { describe, expect, it } from "vitest";
import {
  clearSessionNoteDraft,
  noteInputAfterFinish,
  readSessionNoteDraft,
  writeSessionNoteDraft,
} from "./session-note-draft";

describe("session note draft", () => {
  it("keeps the typed note until it is cleared", () => {
    writeSessionNoteDraft("called the client");
    expect(readSessionNoteDraft()).toBe("called the client");
    clearSessionNoteDraft();
    expect(readSessionNoteDraft()).toBe("");
  });

  it("clears the timer field after finish saved the typed note", () => {
    expect(noteInputAfterFinish("called the client", "", true)).toBe("");
  });

  it("keeps a note that is still unsaved when review opens", () => {
    expect(noteInputAfterFinish("called the client", "called the client", true)).toBe(
      "called the client"
    );
  });

  it("leaves the field alone while the timer is still running", () => {
    expect(noteInputAfterFinish("called the client", "", false)).toBe("called the client");
  });
});
