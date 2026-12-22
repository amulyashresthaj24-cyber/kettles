import { describe, expect, it } from "vitest";
import { applyCorsOrigin, handleCors, isAllowedOrigin, withCors } from "./cors";

const request = (origin?: string) =>
  new Request("https://x.supabase.co/functions/v1/tasks", {
    headers: origin ? { Origin: origin } : {},
  });

describe("isAllowedOrigin", () => {
  it("allows the production site, local dev and the desktop webview", () => {
    for (const origin of [
      "https://www.kettles.works",
      "https://kettles.works",
      "http://localhost:3000",
      "tauri://localhost",
      "http://tauri.localhost",
      "https://tauri.localhost",
    ]) {
      expect(isAllowedOrigin(origin)).toBe(true);
    }
  });

  it("refuses other origins", () => {
    expect(isAllowedOrigin("https://evil.example")).toBe(false);
    expect(isAllowedOrigin("https://www.kettles.works.evil.example")).toBe(false);
    expect(isAllowedOrigin("http://localhost:3001")).toBe(false);
  });

  it("matches one DNS label for a wildcard entry", () => {
    const allowed = ["https://kettles-*.vercel.app"];
    expect(isAllowedOrigin("https://kettles-git-main-team.vercel.app", allowed)).toBe(true);
    expect(isAllowedOrigin("https://kettles-a.b.vercel.app", allowed)).toBe(false);
    expect(isAllowedOrigin("https://other-a.vercel.app", allowed)).toBe(false);
  });
});

describe("applyCorsOrigin", () => {
  it("echoes an allowed origin and varies on Origin", () => {
    const res = applyCorsOrigin(
      request("https://www.kettles.works"),
      new Response("{}", { headers: { "Access-Control-Allow-Origin": "*" } })
    );
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://www.kettles.works");
    expect(res.headers.get("Vary")).toContain("Origin");
  });

  it("drops the header for an origin that is not allowed", () => {
    const res = applyCorsOrigin(
      request("https://evil.example"),
      new Response("{}", { headers: { "Access-Control-Allow-Origin": "*" } })
    );
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("keeps status and body", async () => {
    const wrapped = withCors(() => new Response("nope", { status: 401 }));
    const res = await wrapped(request("http://localhost:3000"));
    expect(res.status).toBe(401);
    expect(await res.text()).toBe("nope");
  });
});

describe("handleCors", () => {
  it("allows every method the functions route on at preflight", () => {
    const res = handleCors(new Request("https://x.supabase.co/functions/v1/report-shares/id", { method: "OPTIONS" }));
    const methods = res?.headers.get("Access-Control-Allow-Methods")?.split(", ");
    expect(methods).toEqual(expect.arrayContaining(["GET", "POST", "PUT", "PATCH", "DELETE"]));
  });
});
