import { describe, expect, it } from "vitest";
import { getProjectColor, projectTint, PROJECT_COLOR_HEX } from "./constants";

describe("project display colors", () => {
  it("preserves palette IDs, legacy hex values and caller fallbacks", () => {
    expect(getProjectColor("teal", false)).toBe(PROJECT_COLOR_HEX.teal);
    expect(getProjectColor("#abc", false)).toBe("#abc");
    expect(getProjectColor(undefined, false)).toBe(PROJECT_COLOR_HEX.blue);
    expect(getProjectColor("missing", false, "currentColor")).toBe("currentColor");
  });

  it("uses ink for every stored color in Analog", () => {
    for (const color of ["teal", "#abc", "missing", undefined]) {
      expect(getProjectColor(color, true)).toBe("var(--lcd-ink)");
    }
  });

  it("tints CSS variables without requiring a hex color", () => {
    expect(projectTint("var(--lcd-ink)", 12)).toBe("color-mix(in srgb, var(--lcd-ink) 12%, transparent)");
  });
});
