import { describe, expect, it } from "vitest";
import { isNavItemActive } from "./nav";

describe("isNavItemActive", () => {
  it("matches the exact nav path", () => {
    expect(isNavItemActive("/projects", "/projects")).toBe(true);
    expect(isNavItemActive("/tasks", "/tasks")).toBe(true);
  });

  it("keeps Projects active on the project detail route", () => {
    expect(isNavItemActive("/projects/view", "/projects")).toBe(true);
  });

  it("keeps Settings active on nested settings routes", () => {
    expect(isNavItemActive("/settings/google-calendar/callback", "/settings")).toBe(true);
  });

  it("does not highlight a different section", () => {
    expect(isNavItemActive("/projects/view", "/tasks")).toBe(false);
    expect(isNavItemActive("/projects", "/report")).toBe(false);
    expect(isNavItemActive("/report", "/projects")).toBe(false);
  });

  it("does not treat a longer sibling path as nested", () => {
    expect(isNavItemActive("/projects-archive", "/projects")).toBe(false);
  });

  it("returns false when the path is missing", () => {
    expect(isNavItemActive(null, "/projects")).toBe(false);
    expect(isNavItemActive(undefined, "/projects")).toBe(false);
    expect(isNavItemActive("", "/projects")).toBe(false);
  });
});
