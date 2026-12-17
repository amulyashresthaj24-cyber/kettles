/**
 * Local test bench for browser-site tracking.
 *
 *   npm run browser-usage:harness
 *   npm run browser-usage:harness -- --check
 *
 * Speaks the companion's loopback contract (GET /v1/health, POST /v1/browser/focus)
 * and adds foreground controls the Windows poll would supply.
 */

import http from "node:http";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hostFromUrl } from "../../extension/shared/host.mjs";
import {
  ageSightings,
  applyForeground,
  createState,
  normalizeHost,
  noteBrowserFocus,
  setSession,
  setTracking,
  snapshot,
  summarize,
  workdaySpans,
} from "./model.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const page = readFileSync(join(here, "bench.html"));
const PORT_LO = 41999;
const PORT_HI = 42010;

function propertyCheck() {
  const spans = workdaySpans();
  const leaked = spans.some((span) => span.site && /[/?]|token|PRIVATE/i.test(span.site));
  const sites = spans.map((span) => span.site).filter(Boolean);
  if (leaked || !sites.includes("github.com") || !sites.includes("mail.google.com")) {
    console.error(JSON.stringify(spans, null, 2));
    process.exit(1);
  }
  console.log(JSON.stringify(spans, null, 2));
}

if (process.argv.includes("--check")) {
  propertyCheck();
  process.exit(0);
}

const state = createState();
let offset = 0;
let foreground = null;
let port = PORT_LO;

function now() {
  return Date.now() + offset;
}

function boot() {
  offset = 0;
  foreground = null;
  state.current = null;
  state.spans = [];
  state.sightings = [];
  const t = now();
  setTracking(state, { app: true, sites: true, now: t });
  setSession(state, "harness-session", true, t);
}

function displayName(exe, site) {
  if (site) return site;
  const names = {
    "code.exe": "VS Code",
    "chrome.exe": "Chrome",
    "msedge.exe": "Edge",
    "brave.exe": "Brave",
    "slack.exe": "Slack",
  };
  return names[String(exe || "").toLowerCase()] || exe;
}

function slicesOf(spans) {
  const totals = new Map();
  for (const span of spans) {
    const key = span.site || span.exe;
    const row = totals.get(key) || { name: displayName(span.exe, span.site), seconds: 0 };
    row.seconds += span.seconds;
    totals.set(key, row);
  }
  return [...totals.values()].sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 8192) {
        reject(Object.assign(new Error("too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("bad json"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function send(res, status, body, type = "application/json") {
  const payload = type === "application/json" ? JSON.stringify(body) : body;
  res.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
  });
  res.end(payload);
}

function foreignOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  if (origin.startsWith("chrome-extension://") || origin.startsWith("moz-extension://")) return false;
  if (origin === `http://127.0.0.1:${port}`) return false;
  return true;
}

async function handle(req, res) {
  if (foreignOrigin(req)) {
    send(res, 403, { ok: false, error: "origin_forbidden" });
    return;
  }
  const url = new URL(req.url || "/", `http://127.0.0.1:${port}`);
  const path = url.pathname;

  if (req.method === "GET" && (path === "/" || path === "/bench")) {
    send(res, 200, page, "text/html; charset=utf-8");
    return;
  }
  if (req.method === "GET" && path === "/v1/health") {
    send(res, 200, { ok: true, version: "harness", port });
    return;
  }
  if (req.method === "GET" && path === "/v1/usage/state") {
    const t = now();
    const spans = summarize(snapshot(state, 0, t + 1, t));
    send(res, 200, {
      ok: true,
      port,
      now: t,
      foreground,
      browserSites: state.browserSites,
      spans,
      slices: slicesOf(spans),
    });
    return;
  }
  if (req.method !== "POST") {
    send(res, 404, { ok: false, error: "not_found" });
    return;
  }

  const body = await readBody(req);
  const t = now();
  if (path === "/v1/browser/focus") {
    const fromUrl = typeof body.url === "string" && body.url.trim() ? hostFromUrl(body.url) : null;
    const host = fromUrl || (typeof body.host === "string" ? body.host : null);
    const browserExe = typeof body.browserExe === "string" && body.browserExe.trim()
      ? body.browserExe
      : "chrome.exe";
    const recorded = noteBrowserFocus(state, { browserExe, host, now: t });
    send(res, 200, { ok: true, recorded, host: host ? normalizeHost(host) : null });
    return;
  }
  if (path === "/v1/usage/foreground") {
    foreground = typeof body.exe === "string" && body.exe.trim() ? body.exe.trim() : null;
    applyForeground(state, { exe: foreground, now: t });
    send(res, 200, { ok: true, foreground });
    return;
  }
  if (path === "/v1/usage/advance") {
    const ms = Number(body.ms);
    offset += Number.isFinite(ms) && ms > 0 ? ms : 60_000;
    send(res, 200, { ok: true, now: now() });
    return;
  }
  if (path === "/v1/usage/age") {
    const ms = Number(body.ms);
    ageSightings(state, Number.isFinite(ms) ? ms : 181_000, now());
    send(res, 200, { ok: true });
    return;
  }
  if (path === "/v1/usage/reset") {
    boot();
    send(res, 200, { ok: true });
    return;
  }
  send(res, 404, { ok: false, error: "not_found" });
}

function listen(start) {
  return new Promise((resolve, reject) => {
    const tryPort = (candidate) => {
      if (candidate > PORT_HI) {
        reject(new Error(`no free port in ${PORT_LO}..${PORT_HI}`));
        return;
      }
      const server = http.createServer((req, res) => {
        handle(req, res).catch((error) => {
          if (!res.headersSent) send(res, error.status || 500, { ok: false, error: "bad_body" });
        });
      });
      server.on("error", () => tryPort(candidate + 1));
      server.listen(candidate, "127.0.0.1", () => resolve(server));
    };
    tryPort(start);
  });
}

boot();
const server = await listen(PORT_LO);
port = server.address().port;
console.log(`Browser activity test bench at http://127.0.0.1:${port}/`);
console.log("Companion contract: GET /v1/health  POST /v1/browser/focus");
