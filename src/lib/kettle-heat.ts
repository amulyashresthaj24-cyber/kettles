/**
 * How hot the kettle is. Pure, and apart from lcd.ts so the marketing site can
 * use it without the report code.
 */

/** Heat with nothing running but work already logged today: warm, no more. */
export const WARM = 0.24;
/** Kept as low as a kettle that has just come off the ring. */
const OFF_THE_RING = 0.1;
/** An open-ended timer has no boil to reach, so it settles at a simmer. */
const SIMMER = 0.7;

/**
 * How hot the kettle is, 0 cold to 1 boiling.
 *
 * With a planned time the heat follows it: the lid starts to rattle around the
 * last fifth, and the full boil means the plan is used up.
 */
export function kettleHeat(session: { elapsed: number; planned: number; paused: boolean } | null, warm = false): number {
  if (!session) return warm ? WARM : 0;
  if (session.paused) return OFF_THE_RING;
  if (session.planned > 0) {
    const progress = session.elapsed / session.planned;
    return progress >= 1 ? 1 : 0.3 + 0.55 * Math.max(0, progress);
  }
  return 0.35 + (SIMMER - 0.35) * Math.min(1, session.elapsed / 600);
}
