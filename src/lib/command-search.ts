/** Ranking for the command palette and searchable menus. */

export interface Searchable {
  label: string;
  /** Other words that should find this row, e.g. "log out" for Sign out. */
  keywords?: string;
}

// Built from a string: the TypeScript target predates the "u" literal flag.
const NOT_WORD = new RegExp("[^\\p{L}\\p{N}]+", "u");

/** 0 means no match. Prefix beats word start, beats inside a word, beats initials. */
export function matchScore(item: Searchable, query: string): number {
  const q = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!q) return 1;
  const label = item.label.toLowerCase();
  if (label === q) return 100;
  if (label.startsWith(q)) return 90;
  if (label.includes(` ${q}`)) return 75;
  if (label.includes(q)) return 60;

  const haystack = `${label} ${item.keywords?.toLowerCase() ?? ""}`;
  const words = haystack.split(NOT_WORD).filter(Boolean);
  // Every typed word starts some word in the row, in any order.
  if (q.split(" ").every((part) => words.some((word) => word.startsWith(part)))) return 45;

  const initials = label
    .split(NOT_WORD)
    .filter(Boolean)
    .map((word) => word[0])
    .join("");
  if (q.length > 1 && initials.startsWith(q.replace(/ /g, ""))) return 30;
  return 0;
}

/** Best first. Equal scores keep the order they came in. */
export function rankBySearch<T extends Searchable>(items: readonly T[], query: string): T[] {
  if (!query.trim()) return [...items];
  return items
    .map((item, index) => ({ item, index, score: matchScore(item, query) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map((row) => row.item);
}
