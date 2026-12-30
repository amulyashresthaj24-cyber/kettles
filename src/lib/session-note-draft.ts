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
