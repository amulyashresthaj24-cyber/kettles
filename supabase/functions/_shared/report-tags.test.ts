import { describe, expect, it } from "vitest";
import { rowHasReportTag, stringTags } from "./report-tags";

describe("shared report tags", () => {
  it("matches a companion tag even when the task has none", () => {
    expect(rowHasReportTag([], ["design"], "design")).toBe(true);
    expect(rowHasReportTag(["ops"], ["design"], "design")).toBe(true);
    expect(rowHasReportTag([], ["design"], "ops")).toBe(false);
    expect(rowHasReportTag(["Design"], ["design"], "design")).toBe(true);
  });

  it("drops blank and non-string tags", () => {
    expect(stringTags([" design ", "", 3, null])).toEqual(["design"]);
  });
});
