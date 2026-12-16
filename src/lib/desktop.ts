"use client";

/**
 * Desktop bridge adapter for Tauri IPC.
 * Provides helpers to detect desktop environment and invoke Tauri commands.
 * Falls back gracefully when running in a regular browser.
 */

import type { AppUsageSpan } from "./app-usage";

export type { AppUsageSpan };

// ---------------------------------------------------------------------------
// Environment detection
// ---------------------------------------------------------------------------

type TauriGlobals = typeof window & {
  __TAURI__?: {
    core?: typeof import("@tauri-apps/api/core");
    event?: typeof import("@tauri-apps/api/event");
  };
  __TAURI_INTERNALS__?: unknown;
};

/** Returns true when running inside a Tauri desktop shell. */
export function isDesktop(): boolean {
  if (typeof window === "undefined") return false;
  const tauriWindow = window as TauriGlobals;
  return !!(tauriWindow.__TAURI_INTERNALS__ || tauriWindow.__TAURI__);
}

/** Returns true when running in a regular browser (not Tauri). */
export function isWeb(): boolean {
  return !isDesktop();
}

// ---------------------------------------------------------------------------
// Tauri dynamic import helpers
// ---------------------------------------------------------------------------

/**
 * Dynamically import the Tauri `core` API.
 * Returns null when not running inside Tauri.
 */
async function getTauriCore() {
  if (!isDesktop()) return null;
  try {
    return await import("@tauri-apps/api/core");
  } catch {
    return (window as TauriGlobals).__TAURI__?.core ?? null;
  }
}

/**
 * Dynamically import the Tauri `event` API.
 */
async function getTauriEvent() {
  if (!isDesktop()) return null;
  try {
    return await import("@tauri-apps/api/event");
  } catch {
    return (window as TauriGlobals).__TAURI__?.event ?? null;
  }
}

// ---------------------------------------------------------------------------
// IPC: Invoke Tauri Rust commands
// ---------------------------------------------------------------------------

/**
 * Invoke a Tauri command by name. No-ops when not running in desktop mode.
 */
export async function invoke<T = unknown>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  const core = await getTauriCore();
  if (!core) return null;
  return core.invoke<T>(cmd, args);
}

// ---------------------------------------------------------------------------
// Events: Listen to Rust → Frontend events
// ---------------------------------------------------------------------------

type UnlistenFn = () => void;

/**
 * Listen for a named event emitted by the Rust backend.
 * Returns an unlisten function, or a no-op when not in desktop mode.
 */
export async function listen<T = unknown>(
  event: string,
  handler: (payload: T) => void
): Promise<UnlistenFn> {
  const eventApi = await getTauriEvent();
  if (!eventApi) return () => {};
  return eventApi.listen<T>(event, (e) => handler(e.payload));
}

/**
 * Emit a named event from the frontend to the Rust backend.
 */
export async function emit(event: string, payload?: unknown): Promise<void> {
  const eventApi = await getTauriEvent();
  if (!eventApi) return;
  await eventApi.emit(event, payload);
}

// ---------------------------------------------------------------------------
// Desktop-specific window helpers
// ---------------------------------------------------------------------------

/** Minimize the window to the system tray (hide). */
export async function hideToTray(): Promise<void> {
  await invoke("hide_to_tray");
}

/** Show the main window (restore from tray). */
export async function showFromTray(): Promise<void> {
  await invoke("show_from_tray");
}

/** Switch to mini-widget mode. */
export async function enterMiniMode(): Promise<void> {
  await invoke("enter_mini_mode");
}

/** Switch back to full window mode. */
export async function exitMiniMode(): Promise<void> {
  await invoke("exit_mini_mode");
}

/** Enable or disable native idle detection events in the Tauri shell. */
export async function setIdleDetectionEnabled(enabled: boolean): Promise<void> {
  await invoke("set_idle_detection_enabled", { enabled });
}

/** Opt-in personal app-usage capture (timer-only, local, not billed). */
export async function setAppUsageEnabled(enabled: boolean): Promise<void> {
  await invoke("set_app_usage_enabled", { enabled });
}

/** Opt-in hostname capture for browser spans. Requires app-usage capture. */
export async function setBrowserSiteTracking(enabled: boolean): Promise<void> {
  await invoke("set_browser_site_tracking", { enabled });
}

/** Tell the capture thread whether a timer session is currently running. */
export async function setAppUsageSession(
  sessionId: string | null,
  running: boolean
): Promise<void> {
  await invoke("set_app_usage_session", { sessionId, running });
}

/** Local spans overlapping `[fromMs, toMs]`. Empty on web. */
export async function getAppUsageSummary(
  fromMs: number,
  toMs: number
): Promise<AppUsageSpan[]> {
  const rows = await invoke<AppUsageSpan[]>("get_app_usage_summary", { fromMs, toMs });
  return rows ?? [];
}

/** Delete all locally stored app-usage spans. */
export async function clearAppUsage(): Promise<void> {
  await invoke("clear_app_usage");
}

/** Seconds without input before the timer auto-pauses. Floored at 30s in Rust. */
export async function setIdleThresholdSeconds(seconds: number): Promise<void> {
  await invoke("set_idle_threshold_seconds", { seconds: Math.round(seconds) });
}

/** Show a native desktop notification when running under Tauri. */
export async function showDesktopNotification(title: string, body: string): Promise<void> {
  await invoke("show_notification", { title, body });
}

/** Installed app version from Tauri. Null on web. */
export async function getAppVersion(): Promise<string | null> {
  if (!isDesktop()) return null;
  try {
    const { getVersion } = await import("@tauri-apps/api/app");
    return await getVersion();
  } catch {
    return null;
  }
}

/**
 * M2 — manual "AI running" toggle. Opens/closes a non-expiring bridge lease
 * so idle auto-pause is suppressed without agent hooks. Emits the same
 * agent-run-started / agent-run-finished events as HTTP hooks.
 */
export async function setManualAgentActive(active: boolean): Promise<void> {
  await invoke("set_manual_agent_active", { active });
}

// ---------------------------------------------------------------------------
// Online / Offline status
// ---------------------------------------------------------------------------

type ConnectionCallback = (online: boolean) => void;

let _listeners: ConnectionCallback[] = [];
let _initialized = false;

function _notifyAll(online: boolean) {
  _listeners.forEach((cb) => cb(online));
}

/**
 * Set when a request failed to reach the server even though the OS reports a
 * connection: captive-portal Wi-Fi, DNS trouble, a Supabase outage.
 * `navigator.onLine` stays true through all of those, so writes were sent,
 * failed, and surfaced as errors instead of being queued.
 */
let _serverUnreachable = false;
let _probeTimer: ReturnType<typeof setTimeout> | null = null;
/** How long to treat the server as down before letting the next request try again. */
const UNREACHABLE_RETRY_MS = 30_000;

/** Get current online status: a connection, and the server answering on it. */
export function isOnline(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine && !_serverUnreachable;
}

/**
 * A request got no answer from the server. Reports offline to every listener,
 * then reports online again after a delay so the sync queue makes one more
 * attempt; a failed attempt lands back here.
 */
export function markServerUnreachable(): void {
  if (_serverUnreachable) return;
  _serverUnreachable = true;
  _notifyAll(false);
  _probeTimer = setTimeout(() => {
    _probeTimer = null;
    markServerReachable();
  }, UNREACHABLE_RETRY_MS);
}

/** A request got an answer. Clears an earlier `markServerUnreachable`. */
export function markServerReachable(): void {
  if (_probeTimer) {
    clearTimeout(_probeTimer);
    _probeTimer = null;
  }
  if (!_serverUnreachable) return;
  _serverUnreachable = false;
  if (isOnline()) _notifyAll(true);
}

// Named, so they can actually be removed. Inline closures were registered on
// window once and never detached, outliving every unsubscribe.
// A new network gets a fresh chance: drop any earlier "unreachable" verdict.
const _onOnline = () => {
  if (_probeTimer) {
    clearTimeout(_probeTimer);
    _probeTimer = null;
  }
  _serverUnreachable = false;
  _notifyAll(true);
};
const _onOffline = () => _notifyAll(false);

/** Register a callback for online/offline changes. Returns an unsubscribe fn. */
export function onConnectionChange(cb: ConnectionCallback): () => void {
  _listeners.push(cb);

  if (!_initialized && typeof window !== "undefined") {
    window.addEventListener("online", _onOnline);
    window.addEventListener("offline", _onOffline);
    _initialized = true;
  }

  return () => {
    _listeners = _listeners.filter((l) => l !== cb);
    if (_listeners.length === 0 && _initialized && typeof window !== "undefined") {
      window.removeEventListener("online", _onOnline);
      window.removeEventListener("offline", _onOffline);
      _initialized = false;
    }
  };
}
