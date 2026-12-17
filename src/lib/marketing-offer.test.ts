import { describe, expect, it } from "vitest";
import {
  BETA_OFFER,
  CATEGORY_PRICES,
  FEATURE_CHAPTERS,
  FEATURE_PATHS,
  INCLUDED_NOW,
  NOT_FOR_SALE,
  PRICING_FAQS,
} from "./marketing-offer";

describe("marketing offer", () => {
  it("publishes a free beta and no Kettles price", () => {
    expect(BETA_OFFER.priceUsd).toBe(0);
    expect(BETA_OFFER.cardRequired).toBe(false);
    expect(NOT_FOR_SALE.map((item) => item.title)).toContain("A paid upgrade");
    expect(NOT_FOR_SALE.map((item) => item.title)).toContain("Team workspaces");

    const kettlesCopy = [
      ...INCLUDED_NOW,
      ...NOT_FOR_SALE.flatMap((item) => [item.title, item.detail]),
      ...PRICING_FAQS.flatMap(([question, answer]) => [question, answer]),
    ].join(" ");
    expect(kettlesCopy).not.toMatch(/\$\s*[1-9]/);
    expect(kettlesCopy).not.toMatch(/\bPro\b/);
  });

  it("keeps competitor prices labeled as theirs", () => {
    expect(CATEGORY_PRICES.map((row) => row.name)).toEqual(["Harvest", "Toggl Track", "Clockify"]);
    for (const row of CATEGORY_PRICES) {
      expect(row.price).toMatch(/\$\d/);
      expect(row.source).toMatch(/^https:\/\//);
    }
  });

  it("links every homepage path to a real feature chapter", () => {
    const ids = new Set(FEATURE_CHAPTERS.map((chapter) => chapter.id));
    for (const path of FEATURE_PATHS) {
      expect(ids.has(path.id)).toBe(true);
    }
    expect(new Set(FEATURE_CHAPTERS.map((chapter) => chapter.id)).size).toBe(FEATURE_CHAPTERS.length);
  });
});
