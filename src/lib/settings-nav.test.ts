import { describe, expect, it } from "vitest";
import {
  backLabel,
  filterSettingsIndex,
  focusDurationLabel,
  groupSettingsRows,
  hrefForScreen,
  parentScreen,
  screenFromTab,
} from "./settings-nav";

describe("settings navigation", () => {
  it("maps legacy tabs and unknown values", () => {
    expect(screenFromTab(null)).toBe("root");
    expect(screenFromTab("")).toBe("root");
    expect(screenFromTab("profile")).toBe("account");
    expect(screenFromTab("preferences")).toBe("root");
    expect(screenFromTab("pet")).toBe("pet");
    expect(screenFromTab("nope")).toBe("root");
  });

  it("knows which screen a back button returns to", () => {
    expect(parentScreen("password")).toBe("account");
    expect(backLabel("password")).toBe("Account");
    expect(parentScreen("display")).toBe("root");
    expect(backLabel("timer")).toBe("Settings");
  });

  it("writes a settings href and drops the tab on the index", () => {
    expect(hrefForScreen("root")).toBe("/settings");
    expect(hrefForScreen("timer")).toBe("/settings?tab=timer");
    expect(hrefForScreen("root", "tab=display&foo=1")).toBe("/settings?foo=1");
  });

  it("hides the mascot row on the web and finds child settings from the index", () => {
    const web = filterSettingsIndex("", { includeDesktop: false });
    expect(web.account).toBe(true);
    expect(web.rows.map((row) => row.screen)).not.toContain("pet");

    const desktop = filterSettingsIndex("", { includeDesktop: true });
    expect(desktop.rows.map((row) => row.screen)).toContain("pet");

    const alarm = filterSettingsIndex("whistle", { includeDesktop: true });
    expect(alarm.account).toBe(false);
    expect(alarm.rows.map((row) => row.screen)).toEqual(["timer"]);

    const password = filterSettingsIndex("password");
    expect(password.account).toBe(true);
    expect(password.rows).toHaveLength(0);

    const theme = filterSettingsIndex("dark theme");
    expect(theme.rows.map((row) => row.screen)).toEqual(["display"]);

    const sites = filterSettingsIndex("website", { includeDesktop: true });
    expect(sites.rows.map((row) => row.screen)).toEqual(["desktop"]);
  });

  it("keeps consecutive rows under one section header", () => {
    const { rows } = filterSettingsIndex("", { includeDesktop: true });
    expect(groupSettingsRows(rows).map((group) => group.section)).toEqual([
      "Appearance",
      "Focus",
      "Desktop",
      "Workspace",
      "Data",
    ]);
  });

  it("labels an unset focus duration as open-ended", () => {
    expect(focusDurationLabel(0)).toBe("Open-ended");
    expect(focusDurationLabel(undefined)).toBe("Open-ended");
    expect(focusDurationLabel(25)).toBe("25 min");
  });
});
