import { describe, expect, it } from "vitest";
import {
  MOBILE_TAB_HREFS,
  NAV_FOOTER_ITEMS,
  NAV_GROUPS,
  allNavItems,
  mobileMoreGroups,
} from "./nav-items";

describe("nav items", () => {
  it("keeps every current destination exactly once", () => {
    const hrefs = allNavItems().map((item) => item.href);
    expect(hrefs).toEqual([
      "/dashboard",
      "/tasks",
      "/timer",
      "/calendar",
      "/drafts",
      "/reminders",
      "/projects",
      "/report",
      "/invoices",
      "/settings",
    ]);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it("groups daily work, planning, review, and billing", () => {
    expect(NAV_GROUPS.map((group) => group.label)).toEqual([
      "Track",
      "Plan",
      "Analyze",
      "Bill",
    ]);
    expect(NAV_GROUPS.find((group) => group.id === "plan")?.items.map((item) => item.href)).toEqual([
      "/projects",
    ]);
    expect(NAV_FOOTER_ITEMS.map((item) => item.href)).toEqual(["/settings"]);
  });

  it("puts leftover destinations in the mobile More sheet by group", () => {
    expect(MOBILE_TAB_HREFS).toEqual(["/dashboard", "/tasks", "/timer", "/report"]);
    expect(mobileMoreGroups().map((group) => [group.label, group.items.map((item) => item.href)])).toEqual([
      ["Track", ["/calendar", "/drafts", "/reminders"]],
      ["Plan", ["/projects"]],
      ["Bill", ["/invoices"]],
    ]);
  });
});
