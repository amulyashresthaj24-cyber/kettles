import { describe, expect, it } from "vitest";
import { allNavItems } from "./nav-items";
import { GO_TO_KEYS, SHORTCUTS, goToHref } from "./shortcuts";

describe("go-to shortcuts", () => {
  it("gives every nav destination its own key", () => {
    const hrefs = allNavItems().map((item) => item.href);
    expect(Object.keys(GO_TO_KEYS).sort()).toEqual([...hrefs].sort());
    expect(new Set(Object.values(GO_TO_KEYS)).size).toBe(hrefs.length);
    for (const href of hrefs) expect(goToHref(GO_TO_KEYS[href].toUpperCase())).toBe(href);
    expect(goToHref("z")).toBeUndefined();
  });

  it("lists no combination twice in one scope", () => {
    const seen = SHORTCUTS.map((s) => `${s.scope}:${s.keys.join("+")}`);
    expect(new Set(seen).size).toBe(seen.length);
  });
});
