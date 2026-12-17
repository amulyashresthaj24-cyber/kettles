/**
 * Executable spec for personal app-usage spans, including browser sites.
 *
 * `src-tauri/src/app_usage.rs` follows these rules. The test bench replays
 * them on machines that cannot read the Windows foreground window.
 */

export const MIN_SPAN_MS = 1_000;
export const MERGE_GAP_MS = 3_000;
export const SITE_FRESH_MS = 180_000;
export const RETENTION_MS = 90 * 86_400_000;

export const BROWSER_EXES = [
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
];

export function isBrowserExe(exe) {
  return BROWSER_EXES.includes(String(exe || "").trim().toLowerCase());
}

function isIpOrLocal(host) {
  if (host === "localhost" || host === "::1" || host === "[::1]") return true;
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
}

function validLabel(label) {
  if (!label || label.length > 63) return false;
  if (label.startsWith("-") || label.endsWith("-")) return false;
  return /^[a-z0-9-]+$/.test(label);
}

function validHostname(name) {
  if (!name || name.length > 253) return false;
  if (name.startsWith(".") || name.endsWith(".") || name.includes("..")) return false;
  return name.split(".").every(validLabel);
}

function splitHostPort(input) {
  if (input.startsWith("[")) {
    const end = input.indexOf("]");
    if (end < 0) return null;
    const name = input.slice(0, end + 1);
    const after = input.slice(end + 1);
    if (!after) return { name, port: null };
    if (!after.startsWith(":")) return null;
    const port = after.slice(1);
    if (!port || port.includes(":")) return null;
    return { name, port };
  }
  const colon = input.indexOf(":");
  if (colon < 0) return { name: input, port: null };
  if (input.indexOf(":", colon + 1) !== -1) return null;
  const port = input.slice(colon + 1);
  if (!port) return null;
  return { name: input.slice(0, colon), port };
}

/** Accept a hostname the companion already extracted. Reject full addresses. */
export function normalizeHost(raw) {
  let s = String(raw ?? "").trim().toLowerCase();
  while (s.endsWith(".")) s = s.slice(0, -1);
  if (!s || s.length > 253) return null;
  if (/[/?#@\\\s"'<>]/.test(s)) return null;

  const split = splitHostPort(s);
  if (!split || !split.name) return null;

  let name = split.name;
  if (name.startsWith("www.")) name = name.slice(4);
  if (name === "::1") name = "[::1]";
  if (name === "[::1]") {
    // IPv6 loopback is not a DNS label.
  } else if (!validHostname(name)) {
    return null;
  }

  const port = split.port;
  if (port == null) return name;
  if (!/^\d{1,5}$/.test(port)) return null;
  const n = Number(port);
  if (!Number.isInteger(n) || n < 1 || n > 65535) return null;
  if (isIpOrLocal(name) && port !== "80" && port !== "443") return `${name}:${port}`;
  return name;
}

export function createState() {
  return {
    enabled: false,
    browserSites: false,
    running: false,
    sessionId: null,
    current: null,
    spans: [],
    sightings: [],
  };
}

function prune(state, now) {
  const cutoff = now - RETENTION_MS;
  state.spans = state.spans.filter((span) => span.endedAt >= cutoff);
}

function closeCurrent(state, now) {
  const cur = state.current;
  state.current = null;
  if (!cur) return;
  if (now - cur.startedAt < MIN_SPAN_MS) return;

  const last = state.spans[state.spans.length - 1];
  const same =
    last &&
    last.exe.toLowerCase() === cur.exe.toLowerCase() &&
    (last.site || null) === (cur.site || null) &&
    last.sessionId === cur.sessionId &&
    cur.startedAt - last.endedAt <= MERGE_GAP_MS &&
    cur.startedAt >= last.endedAt;

  if (same) last.endedAt = now;
  else {
    state.spans.push({
      exe: cur.exe,
      site: cur.site ?? null,
      startedAt: cur.startedAt,
      endedAt: now,
      sessionId: cur.sessionId,
    });
  }
  prune(state, now);
}

function freshSightings(state, now) {
  return state.sightings.filter((s) => now - s.seenAt <= SITE_FRESH_MS && now >= s.seenAt);
}

export function siteForForeground(state, exe, now) {
  if (!state.browserSites || !isBrowserExe(exe)) return null;
  const fresh = freshSightings(state, now);
  const hit = fresh.find((s) => s.exe.toLowerCase() === String(exe).toLowerCase());
  if (hit) return hit.host;
  // One companion, and a browser is in front: Brave often reports itself as Chrome.
  if (fresh.length === 1) return fresh[0].host;
  return null;
}

export function setTracking(state, { app = false, sites = false, now }) {
  const enabled = Boolean(app);
  const browserSites = Boolean(sites) && enabled;
  const stopApp = state.enabled && !enabled;
  const stopSites = state.browserSites && !browserSites;
  state.enabled = enabled;
  state.browserSites = browserSites;
  if (!browserSites) state.sightings = [];
  if ((stopApp || stopSites) && now != null) closeCurrent(state, now);
}

export function setSession(state, sessionId, running, now) {
  const id = sessionId && String(sessionId).trim() ? String(sessionId).trim() : null;
  const isRunning = Boolean(running) && Boolean(id);
  const changed = state.sessionId !== id;
  if (!isRunning || changed) closeCurrent(state, now);
  state.sessionId = id;
  state.running = isRunning;
}

export function noteBrowserFocus(state, { browserExe, host, now }) {
  if (!state.browserSites) return false;
  const exe = String(browserExe || "").trim();
  if (!isBrowserExe(exe)) return false;

  const normalized = host == null || String(host).trim() === "" ? null : normalizeHost(host);
  state.sightings = state.sightings.filter((s) => s.exe.toLowerCase() !== exe.toLowerCase());
  if (normalized) state.sightings.push({ exe, host: normalized, seenAt: now });

  if (state.current) applyForeground(state, { exe: state.current.exe, now });
  return Boolean(normalized);
}

export function applyForeground(state, { exe, now }) {
  if (!state.enabled || !state.running || !state.sessionId || !exe || !String(exe).trim()) {
    closeCurrent(state, now);
    return;
  }
  const name = String(exe).trim();
  const site = siteForForeground(state, name, now);
  const cur = state.current;
  if (
    cur &&
    cur.exe.toLowerCase() === name.toLowerCase() &&
    (cur.site || null) === (site || null) &&
    cur.sessionId === state.sessionId
  ) {
    return;
  }
  closeCurrent(state, now);
  state.current = { exe: name, site, startedAt: now, sessionId: state.sessionId };
}

export function ageSightings(state, ms, now) {
  for (const sighting of state.sightings) sighting.seenAt -= ms;
  if (state.current) applyForeground(state, { exe: state.current.exe, now });
}

export function snapshot(state, fromMs, toMs, now) {
  const out = state.spans
    .filter((span) => span.endedAt > fromMs && span.startedAt < toMs)
    .map((span) => ({ ...span }));
  if (state.current && now > fromMs && state.current.startedAt < toMs) {
    out.push({
      exe: state.current.exe,
      site: state.current.site ?? null,
      startedAt: state.current.startedAt,
      endedAt: Math.max(now, state.current.startedAt),
      sessionId: state.current.sessionId,
    });
  }
  return out;
}

export function summarize(spans) {
  return spans.map((span) => ({
    exe: span.exe,
    site: span.site ?? null,
    seconds: Math.round((span.endedAt - span.startedAt) / 1000),
    sessionId: span.sessionId,
  }));
}

/** A timed session that moves through the editor, GitHub, and Gmail. */
export function workdaySpans() {
  const t = 1_700_000_000_000;
  const state = createState();
  setTracking(state, { app: true, sites: true, now: t });
  setSession(state, "s1", true, t);
  applyForeground(state, { exe: "Code.exe", now: t });
  applyForeground(state, { exe: "chrome.exe", now: t + 30_000 });
  noteBrowserFocus(state, { browserExe: "chrome.exe", host: "github.com", now: t + 32_000 });
  noteBrowserFocus(state, { browserExe: "chrome.exe", host: "mail.google.com", now: t + 90_000 });
  applyForeground(state, { exe: "Code.exe", now: t + 120_000 });
  setSession(state, "s1", false, t + 150_000);
  return summarize(snapshot(state, 0, t + 200_000, t + 150_000));
}
