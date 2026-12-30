import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_PUBLIC_SITE_URL,
  getInternalReportOrigin,
  getSiteOrigin,
  isPublicWebOrigin,
  normalizeOrigin,
} from "./site-url";

const ORIGINAL = {
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  VERCEL_PROJECT_PRODUCTION_URL: process.env.VERCEL_PROJECT_PRODUCTION_URL,
  VERCEL_URL: process.env.VERCEL_URL,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
};

afterEach(() => {
  for (const [key, value] of Object.entries(ORIGINAL)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("normalizeOrigin", () => {
  it("strips a trailing slash", () => {
    expect(normalizeOrigin("https://www.kettles.works/")).toBe("https://www.kettles.works");
  });
});

describe("isPublicWebOrigin", () => {
  it("accepts a public https host", () => {
    expect(isPublicWebOrigin("https://www.kettles.works")).toBe(true);
  });

  it("rejects localhost, Tauri, and non-http origins", () => {
    expect(isPublicWebOrigin("http://localhost:3000")).toBe(false);
    expect(isPublicWebOrigin("https://tauri.localhost")).toBe(false);
    expect(isPublicWebOrigin("tauri://localhost")).toBe(false);
    expect(isPublicWebOrigin(null)).toBe(false);
  });
});

describe("getSiteOrigin", () => {
  it("prefers a public NEXT_PUBLIC_SITE_URL", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "https://preview.kettles.works/";
    process.env.VERCEL_URL = "kettles.vercel.app";
    expect(getSiteOrigin()).toBe("https://preview.kettles.works");
  });

  it("skips a localhost site URL and uses the production default", () => {
    process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
    delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
    delete process.env.VERCEL_URL;
    delete process.env.NEXT_PUBLIC_APP_URL;
    expect(getSiteOrigin()).toBe(DEFAULT_PUBLIC_SITE_URL);
  });
});

describe("getInternalReportOrigin", () => {
  it("keeps a signed-in report link on the public host the user is already using", () => {
    expect(
      getInternalReportOrigin("https://kettles-git-preview.vercel.app", "https://www.kettles.works")
    ).toBe("https://kettles-git-preview.vercel.app");
  });

  it("falls back to the public site from the desktop app", () => {
    expect(getInternalReportOrigin("https://tauri.localhost", "https://www.kettles.works")).toBe(
      "https://www.kettles.works"
    );
  });
});
