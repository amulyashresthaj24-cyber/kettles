import { describe, expect, it } from "vitest";
import { panelClass } from "./system";

describe("panelClass", () => {
  it("uses the shared raised surface, radius, and default padding", () => {
    const classes = panelClass();
    expect(classes).toContain("bg-surface-raised");
    expect(classes).toContain("border-border-subtle");
    expect(classes).toContain("rounded-lg");
    expect(classes).toContain("p-xl");
  });

  it("lets a caller swap padding, tone, and extra layout classes", () => {
    expect(panelClass({ padding: "none" })).not.toContain("p-xl");
    expect(panelClass({ padding: "md", className: "flex items-center" })).toContain("p-md");
    expect(panelClass({ padding: "md", className: "flex items-center" })).toContain("flex");
    expect(panelClass({ tone: "danger" })).toContain("border-error/20");
    expect(panelClass({ tone: "inset", padding: "none" })).toContain("bg-surface-mid");
    expect(panelClass({ interactive: true, padding: "none" })).toContain("card-interactive");
  });
});
