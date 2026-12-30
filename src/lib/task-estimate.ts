export type EstimateInputResult =
  | { ok: true; value: number | null }
  | { ok: false; error: string };

/** Blank or zero means no estimate. Negatives are refused before the save. */
export function parseEstimateMinutes(raw: string): EstimateInputResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };

  const num = Number(trimmed);
  if (!Number.isFinite(num)) return { ok: false, error: "Enter a number of minutes" };
  if (num < 0) return { ok: false, error: "Estimate can't be negative" };
  if (num === 0) return { ok: true, value: null };

  return { ok: true, value: Math.round(num) };
}
