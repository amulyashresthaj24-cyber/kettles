import { describe, expect, it } from "vitest";
import { matchScore, rankBySearch } from "./command-search";

const rows = [
  { label: "Go to Report" },
  { label: "Export report" },
  { label: "Report" },
  { label: "Sign out", keywords: "log out logout" },
  { label: "Create new project" },
];

describe("rankBySearch", () => {
  it("puts the closest match first", () => {
    expect(rankBySearch(rows, "report").map((r) => r.label)).toEqual(["Report", "Go to Report", "Export report"]);
  });
  it("finds rows by keyword, word order and initials", () => {
    expect(rankBySearch(rows, "logout")[0].label).toBe("Sign out");
    expect(rankBySearch(rows, "project new")[0].label).toBe("Create new project");
    expect(rankBySearch(rows, "cnp")[0].label).toBe("Create new project");
  });
  it("returns everything for a blank query and nothing for a miss", () => {
    expect(rankBySearch(rows, "  ")).toHaveLength(rows.length);
    expect(rankBySearch(rows, "zzz")).toEqual([]);
    expect(matchScore({ label: "a.b (c)" }, "(c)")).toBeGreaterThan(0);
  });
});
