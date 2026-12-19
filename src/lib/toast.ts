export type ToastTone = "info" | "success" | "warning" | "error";

/** Newest toast sits at the top of the stack; older ones drop off after this. */
export const TOAST_VISIBLE_LIMIT = 3;

export const TOAST_DEFAULT_MS = 4000;
export const TOAST_WARNING_MS = 5000;
export const TOAST_ERROR_MS = 6000;
export const TOAST_ACTION_MS = 6000;
/** Matches `--motion-base`, the toast exit animation. */
export const TOAST_EXIT_MS = 180;

/**
 * How long a toast stays up when the caller does not pass `durationMs`.
 * Confirmations use the Sonner/Linear 4s default. Warnings, errors, and
 * toasts with an action stay longer so the message can be read and used.
 */
export function toastDurationMs(input: {
  durationMs?: number;
  tone: ToastTone;
  hasAction?: boolean;
}): number {
  if (typeof input.durationMs === "number") return input.durationMs;
  if (input.hasAction) return TOAST_ACTION_MS;
  if (input.tone === "error") return TOAST_ERROR_MS;
  if (input.tone === "warning") return TOAST_WARNING_MS;
  return TOAST_DEFAULT_MS;
}

export function toastIsUrgent(tone: ToastTone): boolean {
  return tone === "warning" || tone === "error";
}
