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

/** A missing-end row belongs in a share window only after its repaired end is known. */
export function missingEndInWindow(endedIso: string | null, startIso: string, endIso: string): boolean {
  return !!endedIso && endedIso >= startIso && endedIso <= endIso;
}
