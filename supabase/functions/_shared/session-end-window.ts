/**
 * Session list filters for rows whose `ended_at` column can drift from JSONB.
 *
 * A column-only window misses a legacy row whose JSONB end was edited long
 * after the column was written. Callers still repair bounds and refilter.
 */

export function sessionEndedInWindowOr(startIso: string, endIso: string, startMs: number, endMs: number): string {
  return [
    `and(ended_at.gte.${startIso},ended_at.lte.${endIso})`,
    `and(data->endedAt.gte.${startMs},data->endedAt.lte.${endMs})`,
    `and(data->>endedAt.gte.${startIso},data->>endedAt.lte.${endIso})`,
  ].join(",");
}

export function sessionEndedSinceOr(startIso: string, startMs: number): string {
  return [
    `ended_at.gte.${startIso}`,
    `data->endedAt.gte.${startMs}`,
    `data->>endedAt.gte.${startIso}`,
  ].join(",");
}

/** Open timers, drafts, and confirmed hours whose end lives only in JSONB. */
export const SESSION_ENDED_AT_MISSING = "ended_at.is.null";

/**
 * A live timer can still have `ended_at` set. The open-timer checks used to
 * look only at a null end, so a leftover stamp hid the clock and allowed a
 * second one.
 *
 * A null end alone is not enough: a saved draft keeps `ended_at` empty, and
 * treating that row as open refused the next timer.
 */
export const SESSION_OPEN_OR = [
  "data->>state.eq.running",
  "data->>state.eq.paused",
  "data->>state.eq.finishing",
  "and(ended_at.is.null,data->>state.is.null)",
].join(",");

/** Same open-timer rule as the app: live state, or a legacy row with no state and no end. */
export function sessionRowIsOpen(row: {
  ended_at?: string | null;
  data?: { state?: unknown } | null;
}): boolean {
  const state = typeof row.data?.state === "string" ? row.data.state : "";
  if (state === "running" || state === "paused" || state === "finishing") return true;
  if (state === "draft" || state === "confirmed" || state === "discarded") return false;
  return row.ended_at == null;
}

/**
 * A saved draft keeps `ended_at` empty. Reviewing it still opens a timer, so
 * the reopen check cannot wait for a leftover end stamp.
 */
export function sessionUpdateOpensTimer(
  current: { ended_at?: string | null; data?: { state?: unknown } | null },
  nextState: unknown
): boolean {
  if (sessionRowIsOpen(current)) return false;
  return nextState === "running" || nextState === "paused" || nextState === "finishing";
}

/** A missing-end row belongs in a share window only after its repaired end is known. */
export function missingEndInWindow(endedIso: string | null, startIso: string, endIso: string): boolean {
  return !!endedIso && endedIso >= startIso && endedIso <= endIso;
}
