/**
 * What the timer, finish screen, and report say about browser sites.
 * Recording itself lives in the desktop shell. See Docs/browser-activity.md.
 */

import { aggregateAppUsage, usableSite, type AppUsageSpan } from "./app-usage";

export { usableSite };

const BROWSER_EXES = new Set([
  "chrome.exe",
  "msedge.exe",
  "firefox.exe",
  "brave.exe",
  "opera.exe",
  "vivaldi.exe",
  "chromium.exe",
  "arc.exe",
  "island.exe",
  "whale.exe",
]);

export function isBrowserExe(exe: string): boolean {
  return BROWSER_EXES.has(exe.trim().toLowerCase());
}

export function describeSessionSites(
  spans: AppUsageSpan[],
  minSeconds = 20
): { line: string; note: string } | null {
  const slices = aggregateAppUsage(spans).filter((slice) => slice.site);
  const total = slices.reduce((sum, slice) => sum + slice.seconds, 0);
  if (slices.length === 0 || total < minSeconds) return null;

  const names = slices.slice(0, 3).map((slice) => slice.name);
  const listed = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const top = slices[0];
  const line =
    slices.length > 1 && top.seconds * 2 >= total
      ? `Most of this session in the browser was ${top.name}.`
      : `In the browser: ${listed}.`;
  const note = `Sites: ${slices.slice(0, 5).map((slice) => slice.name).join(", ")}`;
  return { line, note };
}

/** The focused span, when it is a browser. */
export function liveBrowserLine(spans: AppUsageSpan[]): string | null {
  if (spans.length === 0) return null;
  const latest = spans.reduce((a, b) => (b.endedAt >= a.endedAt ? b : a));
  const site = usableSite(latest.site);
  if (site) return `In the browser · ${site}`;
  if (isBrowserExe(latest.exe)) return "Browser is focused, and no site has been reported yet.";
  return null;
}
