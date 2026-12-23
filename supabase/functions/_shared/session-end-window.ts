/**
 * Session list filters for rows whose `ended_at` column can drift from JSONB.
 *
 * A column-only window misses a legacy row whose JSONB end was edited long
 * after the column was written. Callers still repair bounds and refilter.
 */

export function sessionEndedInWindowOr(startIso: string, endIso: string, startMs: number, endMs: number): string {
  return [
    `and(ended_at.gte.${startIso},ended_at.lte.${endIso})`,
    "ended_at.is.null",
    `and(data->endedAt.gte.${startMs},data->endedAt.lte.${endMs})`,
    `and(data->>endedAt.gte.${startIso},data->>endedAt.lte.${endIso})`,
  ].join(",");
}

export function sessionEndedSinceOr(startIso: string, startMs: number): string {
  return [
    `ended_at.gte.${startIso}`,
    "ended_at.is.null",
    `data->endedAt.gte.${startMs}`,
    `data->>endedAt.gte.${startIso}`,
  ].join(",");
}
