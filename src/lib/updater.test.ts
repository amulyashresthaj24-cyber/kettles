import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let desktop = true;
let checkImpl: () => Promise<unknown> = async () => null;

vi.mock("./desktop", () => ({
  isDesktop: () => desktop,
}));

vi.mock("@tauri-apps/plugin-updater", () => ({
  check: () => checkImpl(),
}));

vi.mock("@tauri-apps/plugin-process", () => ({
  relaunch: async () => undefined,
}));

describe("desktop update check", () => {
  const originalEnable = process.env.NEXT_PUBLIC_ENABLE_UPDATER;

  beforeEach(() => {
    desktop = true;
    checkImpl = async () => null;
    process.env.NEXT_PUBLIC_ENABLE_UPDATER = "1";
  });

  afterEach(() => {
    if (originalEnable === undefined) delete process.env.NEXT_PUBLIC_ENABLE_UPDATER;
    else process.env.NEXT_PUBLIC_ENABLE_UPDATER = originalEnable;
  });

  it("reports current when the feed has no newer build", async () => {
    const { checkForDesktopUpdate } = await import("./updater");
    await expect(checkForDesktopUpdate()).resolves.toEqual({ kind: "current" });
  });

  it("reports a failed check instead of treating it as current", async () => {
    checkImpl = async () => {
      throw new Error("offline");
    };
    const { checkForDesktopUpdate } = await import("./updater");
    await expect(checkForDesktopUpdate()).resolves.toEqual({
      kind: "failed",
      message: "offline",
    });
  });

  it("reports unavailable when this build cannot check", async () => {
    desktop = false;
    const { checkForDesktopUpdate } = await import("./updater");
    await expect(checkForDesktopUpdate()).resolves.toEqual({ kind: "unavailable" });
  });

  it("returns the pending update when a newer build exists", async () => {
    checkImpl = async () => ({
      version: "1.1.14",
      currentVersion: "1.1.13",
      body: "Fixes",
      date: "2026-12-30",
      downloadAndInstall: async () => undefined,
    });
    const { checkForDesktopUpdate } = await import("./updater");
    const result = await checkForDesktopUpdate();
    expect(result.kind).toBe("available");
    if (result.kind === "available") {
      expect(result.update.version).toBe("1.1.14");
      expect(result.update.currentVersion).toBe("1.1.13");
    }
  });
});
