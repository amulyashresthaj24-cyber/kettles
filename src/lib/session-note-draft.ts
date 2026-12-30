/**
 * The timer page keeps an unsaved note in component state. Mini mode and the
 * pet can finish or confirm that session without the page, so the draft has to
 * be readable outside the timer. The text is not keyed by session id: a start
 * replaces the local id with the server id while the clock is already running.
 */

let draftText = "";

export function writeSessionNoteDraft(text: string) {
  draftText = text;
}

export function readSessionNoteDraft(): string {
  return draftText;
}

export function clearSessionNoteDraft() {
  draftText = "";
}

/**
 * Finish from the pet saves the typed note and leaves the timer page mounted.
 * The field still holds that text, and logging the hours would save it again.
 * Clear the field once review is open and nothing is left unsaved.
 */
export function noteInputAfterFinish(
  noteInput: string,
  pendingDraft: string,
  finishing: boolean
): string {
  if (finishing && !pendingDraft.trim()) return "";
  return noteInput;
}
