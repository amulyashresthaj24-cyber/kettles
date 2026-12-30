/**
 * PostgREST returns at most `max_rows` rows per request (1000 in
 * supabase/config.toml, and the hosted default). A list query that does not
 * page silently stops there. Keep PAGE_SIZE at or below max_rows: a short page
 * is read as the end of the list.
 */
export const PAGE_SIZE = 1000;

/** Ceiling on one list response, so a runaway account can't stall the function. */
export const MAX_LIST_ROWS = 50_000;

type PageResult<T> = { data: T[] | null; error: unknown };

/**
 * Read every page of a list query. `page` must build a fresh query on each call
 * (builders mutate, and `.order()` appends) with a total order, ending in
 * `.range(from, to)`.
 */
export async function fetchAllPages<T>(
  page: (from: number, to: number) => PromiseLike<PageResult<T>>,
  maxRows = MAX_LIST_ROWS
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < maxRows; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
  // A full last page used to look like the end of the list, and older rows
  // dropped out of reports with no error. One more row means the cap hid data.
  const extra = await page(maxRows, maxRows);
  if (extra.error) throw extra.error;
  if ((extra.data ?? []).length > 0) {
    throw new Error("List exceeded the maximum number of rows");
  }
  return rows;
}
