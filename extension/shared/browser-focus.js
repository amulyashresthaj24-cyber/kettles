/**
 * Tell the desktop app which site is open, when the user has opted in.
 * Sends a hostname. Never a path, query, title, or keystroke.
 */

import { getSettings } from "./storage.js";
import {
  PORT_HI,
  PORT_LO,
  browserExeFromUserAgent,
  hostFromUrl,
} from "./host.mjs";

export const BROWSER_FOCUS_ALARM = "kettles-browser-focus";

let cachedPort = null;
let lastHost;
let lastAt = 0;

function currentBrowserExe() {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  const hasBrave = typeof navigator !== "undefined" && typeof navigator.brave !== "undefined";
  return browserExeFromUserAgent(ua, hasBrave);
}

async function ping(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/v1/health`, {
      signal: AbortSignal.timeout(400),
    });
    if (!res.ok) return false;
    const body = await res.json();
    return body?.ok === true && Number(body.port) === port;
  } catch {
    return false;
  }
}

export async function discoverPort({ refresh = false } = {}) {
  if (refresh) cachedPort = null;
  if (cachedPort && (await ping(cachedPort))) return cachedPort;

  const ports = [];
  for (let port = PORT_LO; port <= PORT_HI; port += 1) ports.push(port);
  const hits = await Promise.all(ports.map(async (port) => ((await ping(port)) ? port : 0)));
  cachedPort = hits.find((port) => port > 0) || null;
  return cachedPort;
}

export async function desktopStatus() {
  const port = await discoverPort({ refresh: true });
  return port ? { ok: true, port } : { ok: false, port: null };
}

async function postFocus(host) {
  const port = await discoverPort();
  if (!port) return false;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/v1/browser/focus`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ browserExe: currentBrowserExe(), host }),
    });
    if (!res.ok) {
      cachedPort = null;
      return false;
    }
    return true;
  } catch {
    cachedPort = null;
    return false;
  }
}

export async function reportOpenTab({ force = false } = {}) {
  const settings = await getSettings();
  if (!settings.shareOpenSite) {
    if (cachedPort) await postFocus(null);
    lastHost = null;
    return;
  }

  let host = null;
  try {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    host = tab?.url ? hostFromUrl(tab.url) : null;
  } catch {
    host = null;
  }

  const now = Date.now();
  if (!force && lastHost === host && now - lastAt < 15_000) return;
  lastHost = host;
  lastAt = now;
  await postFocus(host);
}

export async function scheduleBrowserFocusAlarm() {
  if (typeof chrome === "undefined" || !chrome.alarms) return;
  const settings = await getSettings();
  await chrome.alarms.clear(BROWSER_FOCUS_ALARM);
  if (!settings.shareOpenSite) {
    if (cachedPort) await postFocus(null);
    return;
  }
  chrome.alarms.create(BROWSER_FOCUS_ALARM, {
    delayInMinutes: 1,
    periodInMinutes: 1,
  });
  await reportOpenTab({ force: true });
}

if (typeof chrome !== "undefined" && chrome.tabs?.onActivated) {
  chrome.tabs.onActivated.addListener(() => {
    void reportOpenTab();
  });
  chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
    if (!tab?.active) return;
    if (!changeInfo.url && changeInfo.status !== "complete") return;
    void reportOpenTab();
  });
}
