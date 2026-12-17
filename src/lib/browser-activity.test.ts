import { describe, expect, it } from "vitest";
import { hostFromUrl, browserExeFromUserAgent } from "../../extension/shared/host.mjs";
import {
  ageSightings,
  applyForeground,
  createState,
  normalizeHost,
  noteBrowserFocus,
  setSession,
  setTracking,
  siteForForeground,
  snapshot,
  summarize,
  workdaySpans,
} from "../../scripts/browser-usage/model.mjs";
import { aggregateAppUsage, type AppUsageSpan } from "./app-usage";
import { describeSessionSites, liveBrowserLine, usableSite } from "./browser-activity";

const T = 1_700_000_000_000;

type OpenSpan = {
  exe: string;
  site: string | null;
  startedAt: number;
  sessionId: string | null;
};

type RecordedSpan = OpenSpan & { endedAt: number };

type RecorderState = {
  enabled: boolean;
  browserSites: boolean;
  sessionId: string | null;
  running: boolean;
  current: OpenSpan | null;
  spans: RecordedSpan[];
  sightings: { exe: string; host: string; seenAt: number }[];
};

function boot(sites = true): RecorderState {
  const state = createState() as RecorderState;
  setTracking(state, { app: true, sites, now: T });
  setSession(state, "s1", true, T);
  return state;
}

describe("hostFromUrl", () => {
  it("keeps the hostname and drops the address around it", () => {
    expect(hostFromUrl("https://www.github.com/kettles/app/pull/12?token=secret#files")).toBe("github.com");
    expect(hostFromUrl("https://mail.google.com/mail/u/0/#inbox")).toBe("mail.google.com");
    expect(hostFromUrl("https://docs.google.com/document/d/PRIVATE_ID/edit")).toBe("docs.google.com");
    expect(hostFromUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("youtube.com");
    expect(hostFromUrl("https://user:pass@github.com/private")).toBe("github.com");
  });

  it("keeps a port on localhost and IP addresses", () => {
    expect(hostFromUrl("http://localhost:3000/timer")).toBe("localhost:3000");
    expect(hostFromUrl("http://127.0.0.1:8080/x")).toBe("127.0.0.1:8080");
    expect(hostFromUrl("http://localhost/")).toBe("localhost");
  });

  it("ignores browser-internal pages", () => {
    expect(hostFromUrl("chrome://newtab")).toBeNull();
    expect(hostFromUrl("about:blank")).toBeNull();
    expect(hostFromUrl("file:///tmp/notes.txt")).toBeNull();
    expect(hostFromUrl("not a url")).toBeNull();
  });

  it("names the browser from the user agent", () => {
    expect(browserExeFromUserAgent("Mozilla/5.0 Chrome/120.0.0.0 Safari/537.36 Edg/120.0.0.0")).toBe("msedge.exe");
    expect(browserExeFromUserAgent("Mozilla/5.0 Firefox/120.0")).toBe("firefox.exe");
    expect(browserExeFromUserAgent("Mozilla/5.0 Chrome/120.0.0.0", true)).toBe("brave.exe");
    expect(browserExeFromUserAgent("Mozilla/5.0 Chrome/120.0.0.0")).toBe("chrome.exe");
  });
});

describe("normalizeHost", () => {
  it("accepts a hostname and rejects a full address", () => {
    expect(normalizeHost("GitHub.com")).toBe("github.com");
    expect(normalizeHost("www.github.com")).toBe("github.com");
    expect(normalizeHost("localhost:3000")).toBe("localhost:3000");
    expect(normalizeHost("github.com:8443")).toBe("github.com");
    expect(normalizeHost("https://github.com/a?token=1")).toBeNull();
    expect(normalizeHost("github.com/secret")).toBeNull();
    expect(normalizeHost("youtube.com?v=1")).toBeNull();
    expect(normalizeHost("")).toBeNull();
  });

  it("accepts every host the companion would send", () => {
    const urls = [
      "https://www.github.com/kettles/app?token=secret",
      "https://mail.google.com/mail/u/0/#inbox",
      "http://localhost:3000/timer",
      "http://127.0.0.1:8080/x",
    ];
    for (const url of urls) {
      const host = hostFromUrl(url);
      expect(host).toBeTruthy();
      expect(normalizeHost(host)).toBe(host);
    }
  });
});

describe("usage recorder", () => {
  it("replays a session across the editor, GitHub, and Gmail", () => {
    expect(workdaySpans()).toEqual([
      { exe: "Code.exe", site: null, seconds: 30, sessionId: "s1" },
      { exe: "chrome.exe", site: null, seconds: 2, sessionId: "s1" },
      { exe: "chrome.exe", site: "github.com", seconds: 58, sessionId: "s1" },
      { exe: "chrome.exe", site: "mail.google.com", seconds: 30, sessionId: "s1" },
      { exe: "Code.exe", site: null, seconds: 30, sessionId: "s1" },
    ]);
  });

  it("drops a site report that has gone stale", () => {
    const state = boot();
    noteBrowserFocus(state, { browserExe: "chrome.exe", host: "github.com", now: T });
    applyForeground(state, { exe: "chrome.exe", now: T + 181_000 });
    setSession(state, "s1", false, T + 200_000);
    const spans = summarize(snapshot(state, 0, T + 300_000, T + 200_000));
    expect(spans).toEqual([
      { exe: "chrome.exe", site: null, seconds: 19, sessionId: "s1" },
    ]);
  });

  it("uses the only fresh site when the browser exe does not match", () => {
    const state = boot();
    noteBrowserFocus(state, { browserExe: "chrome.exe", host: "github.com", now: T });
    applyForeground(state, { exe: "brave.exe", now: T + 1_000 });
    expect(siteForForeground(state, "brave.exe", T + 1_000)).toBe("github.com");
    expect(state.current).toMatchObject({ site: "github.com" });
  });

  it("leaves the site off when two browsers have reported", () => {
    const state = boot();
    noteBrowserFocus(state, { browserExe: "chrome.exe", host: "github.com", now: T });
    noteBrowserFocus(state, { browserExe: "msedge.exe", host: "mail.google.com", now: T });
    applyForeground(state, { exe: "brave.exe", now: T + 1_000 });
    expect(state.current).toMatchObject({ site: null });
  });

  it("does not attach a site to a non-browser", () => {
    const state = boot();
    noteBrowserFocus(state, { browserExe: "chrome.exe", host: "github.com", now: T });
    applyForeground(state, { exe: "slack.exe", now: T + 1_000 });
    expect(state.current).toMatchObject({ exe: "slack.exe", site: null });
  });

  it("records no sites when site tracking is off", () => {
    const state = boot(false);
    expect(noteBrowserFocus(state, { browserExe: "chrome.exe", host: "github.com", now: T })).toBe(false);
    applyForeground(state, { exe: "chrome.exe", now: T });
    setSession(state, "s1", false, T + 10_000);
    const spans = summarize(snapshot(state, 0, T + 20_000, T + 10_000));
    expect(spans).toEqual([{ exe: "chrome.exe", site: null, seconds: 10, sessionId: "s1" }]);
  });

  it("drops switches shorter than a second and merges a brief look-away", () => {
    const state = boot();
    applyForeground(state, { exe: "Code.exe", now: T });
    applyForeground(state, { exe: "chrome.exe", now: T + 500 });
    applyForeground(state, { exe: "Code.exe", now: T + 900 });
    setSession(state, "s1", false, T + 5_900);
    expect(summarize(snapshot(state, 0, T + 9_000, T + 5_900))).toEqual([
      { exe: "Code.exe", site: null, seconds: 5, sessionId: "s1" },
    ]);

    const flicker = boot();
    applyForeground(flicker, { exe: "chrome.exe", now: T });
    noteBrowserFocus(flicker, { browserExe: "chrome.exe", host: "github.com", now: T + 5_000 });
    applyForeground(flicker, { exe: null, now: T + 20_000 });
    applyForeground(flicker, { exe: "chrome.exe", now: T + 22_000 });
    setSession(flicker, "s1", false, T + 40_000);
    expect(summarize(snapshot(flicker, 0, T + 50_000, T + 40_000))).toEqual([
      { exe: "chrome.exe", site: null, seconds: 5, sessionId: "s1" },
      { exe: "chrome.exe", site: "github.com", seconds: 35, sessionId: "s1" },
    ]);
  });

  it("splits spans when the session changes and forgets old history", () => {
    const state = boot();
    applyForeground(state, { exe: "Code.exe", now: T });
    setSession(state, "s2", true, T + 10_000);
    applyForeground(state, { exe: "chrome.exe", now: T + 10_000 });
    setSession(state, "s2", false, T + 20_000);
    const spans = summarize(snapshot(state, 0, T + 30_000, T + 20_000));
    expect(spans.map((span: { sessionId: string | null }) => span.sessionId)).toEqual(["s1", "s2"]);

    const old = boot();
    const ancient = T - 100 * 86_400_000;
    setSession(old, "s1", true, ancient);
    applyForeground(old, { exe: "Code.exe", now: ancient });
    setSession(old, "s1", false, ancient + 10_000);
    setSession(old, "s1", true, T);
    applyForeground(old, { exe: "chrome.exe", now: T });
    setSession(old, "s1", false, T + 5_000);
    const kept = summarize(snapshot(old, 0, T + 9_000, T + 5_000));
    expect(kept).toEqual([{ exe: "chrome.exe", site: null, seconds: 5, sessionId: "s1" }]);
  });

  it("drops a stale site off the open span", () => {
    const state = boot();
    applyForeground(state, { exe: "chrome.exe", now: T });
    noteBrowserFocus(state, { browserExe: "chrome.exe", host: "github.com", now: T + 2_000 });
    ageSightings(state, 181_000, T + 10_000);
    expect(state.current).toMatchObject({ site: null });
    const closed = state.spans.find((span) => span.site === "github.com");
    expect(closed).toBeTruthy();
  });
});

describe("session copy", () => {
  const span = (partial: Partial<AppUsageSpan> & Pick<AppUsageSpan, "exe">): AppUsageSpan => ({
    startedAt: T,
    endedAt: T + 60_000,
    sessionId: "s1",
    ...partial,
  });

  it("describes the sites from a finished session", () => {
    const summary = describeSessionSites([
      span({ exe: "chrome.exe", site: "github.com", endedAt: T + 120_000 }),
      span({ exe: "chrome.exe", site: "mail.google.com", endedAt: T + 40_000 }),
      span({ exe: "Code.exe", endedAt: T + 80_000 }),
    ]);
    expect(summary?.line).toBe("Most of this session in the browser was github.com.");
    expect(summary?.note).toBe("Sites: github.com, mail.google.com");
  });

  it("skips a passing visit", () => {
    expect(describeSessionSites([
      span({ exe: "chrome.exe", site: "github.com", endedAt: T + 5_000 }),
    ])).toBeNull();
  });

  it("names the browser the timer is in", () => {
    expect(liveBrowserLine([span({ exe: "chrome.exe", site: "github.com" })])).toBe("In the browser · github.com");
    expect(liveBrowserLine([span({ exe: "chrome.exe" })])).toBe(
      "Browser is focused, and no site has been reported yet."
    );
    expect(liveBrowserLine([span({ exe: "Code.exe" })])).toBeNull();
    expect(liveBrowserLine([span({ exe: "chrome.exe", site: "github.com/secret" })])).toBe(
      "Browser is focused, and no site has been reported yet."
    );
  });

  it("rejects a site that is really an address", () => {
    expect(usableSite("github.com/secret?token=1")).toBeNull();
    expect(aggregateAppUsage([
      span({ exe: "chrome.exe", site: "github.com/secret", endedAt: T + 30_000 }),
      span({ exe: "chrome.exe", site: "github.com", endedAt: T + 90_000 }),
    ]).map((slice) => slice.name)).toEqual(["github.com", "Chrome"]);
  });
});
