import { describe, expect, it } from "vitest";
import { reportExportFilename } from "./export-filename";

const range = {
  start: new Date(2026, 11, 1),
  end: new Date(2026, 11, 31),
  label: "December 2026",
  key: "2026-12",
};

describe("reportExportFilename", () => {
  it("names the period when no filter is on", () => {
    expect(
      reportExportFilename(
        "current",
        range,
        { projectId: null, clientId: null, tag: null, billable: "all", billed: "all" },
        {},
        "xlsx"
      )
    ).toBe("flowmate-report-current-2026-12.xlsx");
  });

  it("adds the client, project, tag, and billing filters so two exports do not share a name", () => {
    expect(
      reportExportFilename(
        "current",
        range,
        { projectId: "p1", clientId: "c1", tag: "Design", billable: "billable", billed: "unbilled" },
        { project: "Website rebuild", client: "Acme Studio" },
        "pdf"
      )
    ).toBe("flowmate-report-current-2026-12-acme-studio-website-rebuild-design-billable-unbilled.pdf");
  });
});
