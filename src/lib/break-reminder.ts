/** Pet break reminders fire on the configured interval, not in the first seconds. */

export function breakIntervalSeconds(minutes: unknown): number {
  const intervalMin = Number(minutes);
  return (Number.isFinite(intervalMin) && intervalMin >= 1 ? intervalMin : 45) * 60;
}

/**
 * A 2-second window lets a skipped tick still hit the interval. The old check
 * used only `elapsed % interval < 2`, which is also true at 1s and 2s.
 */
export function shouldFireBreakReminder(
  elapsedSeconds: number,
  intervalSeconds: number,
  now: number,
  lastFiredAt: number
): boolean {
  if (!(elapsedSeconds >= intervalSeconds) || !(intervalSeconds > 0)) return false;
  if (elapsedSeconds % intervalSeconds >= 2) return false;
  return now - lastFiredAt > 60_000;
}
