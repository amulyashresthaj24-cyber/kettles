import { describe, expect, it } from "vitest";
import {
  MOBILE_TAB_HREFS,
  NAV_FOOTER_ITEMS,
  NAV_GROUPS,
  allNavItems,
  mobileMoreGroups,
  navGroups,
} from "./nav-items";

describe("nav items", () => {
  it("keeps every current destination exactly once", () => {
    const hrefs = allNavItems().map((item) => item.href);
    expect(hrefs).toEqual([
      "/tasks",
      "/timer",
      "/reminders",
      "/calendar",
      "/projects",
      "/dashboard",
      "/report",
      "/invoices",
      "/drafts",
      "/settings",
    ]);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("groups doing, planning, and review", () => {
    expect(NAV_GROUPS.map((group) => [group.label, group.items.map((item) => item.href)])).toEqual([
      ["Today", ["/tasks", "/timer", "/reminders"]],
      ["Plan", ["/calendar", "/projects", "/dashboard"]],
      ["Review", ["/report", "/invoices", "/drafts"]],
    ]);
    expect(NAV_FOOTER_ITEMS.map((item) => item.href)).toEqual(["/settings"]);
  });

  it("puts leftover destinations in the mobile More sheet by group", () => {
    expect(MOBILE_TAB_HREFS).toEqual(["/dashboard", "/tasks", "/timer", "/report"]);
    expect(mobileMoreGroups().map((group) => [group.label, group.items.map((item) => item.href)])).toEqual([
      ["Today", ["/reminders"]],
      ["Plan", ["/calendar", "/projects"]],
      ["Review", ["/invoices", "/drafts"]],
    ]);
  });

  it("adds Character under Today only while Game Mode is on", () => {
    const today = (gameMode: boolean) => navGroups(gameMode)[0].items.map((item) => item.href);
    expect(today(false)).toEqual(["/tasks", "/timer", "/reminders"]);
    expect(today(true)).toEqual(["/tasks", "/timer", "/reminders", "/character"]);
    expect(mobileMoreGroups(true)[0].items.map((item) => item.href)).toEqual(["/reminders", "/character"]);
  });
});
