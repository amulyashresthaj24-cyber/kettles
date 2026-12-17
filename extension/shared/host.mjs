/**
 * Pure site extraction for the browser companion.
 * No Chrome APIs. The desktop app stores only what this returns.
 *
 * Keep the rules aligned with `normalize_host` in `src-tauri/src/app_usage.rs`
 * and `normalizeHost` in `scripts/browser-usage/model.mjs`.
 */

export const PORT_LO = 41999;
export const PORT_HI = 42010;

export function browserExeFromUserAgent(ua, hasBrave = false) {
  const agent = String(ua || "");
  if (/Edg\//.test(agent)) return "msedge.exe";
  if (/OPR\//.test(agent)) return "opera.exe";
  if (/Vivaldi/i.test(agent)) return "vivaldi.exe";
  if (/Firefox\//.test(agent)) return "firefox.exe";
  if (hasBrave) return "brave.exe";
  return "chrome.exe";
}

function isIpOrLocal(host) {
  if (host === "localhost" || host === "::1" || host === "[::1]") return true;
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
}

/**
 * Hostname only. Paths, queries, fragments, and credentials are dropped.
 * `www.` is removed so www.github.com and github.com are one site.
 * A port is kept for localhost and IP addresses, where it distinguishes apps.
 */
export function hostFromUrl(raw) {
  let url;
  try {
    url = new URL(String(raw || ""));
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;

  let host = url.hostname.toLowerCase().replace(/\.+$/, "");
  if (host.startsWith("www.")) host = host.slice(4);
  if (!host || host.length > 253 || host.includes("..")) return null;
  if (host === "::1") host = "[::1]";

  const port = url.port;
  const keepPort = Boolean(port && port !== "80" && port !== "443" && isIpOrLocal(host));
  return keepPort ? `${host}:${port}` : host;
}
