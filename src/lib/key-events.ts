/** Shared guards for single-key shortcuts. */

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLInputElement &&
      !["checkbox", "radio", "button", "submit", "range"].includes(target.type))
  );
}

/** A dialog or menu owns the keyboard while it is open. One that is closing does not. */
export function isOverlayOpen(): boolean {
  return (
    document.querySelector('[aria-modal="true"]:not([data-closing]), [data-anchored-overlay]') !== null
  );
}

export function isPlainKey(event: KeyboardEvent): boolean {
  return !event.ctrlKey && !event.metaKey && !event.altKey && !event.isComposing;
}
