import { describe, expect, it } from "vitest";
import { placeAnchoredOverlay } from "./anchored-overlay";

const viewport = { width: 800, height: 600 };
const anchor = { top: 200, left: 40, bottom: 236, width: 160 };

describe("placeAnchoredOverlay", () => {
  it("opens below the anchor when there is room", () => {
    const place = placeAnchoredOverlay(anchor, viewport, { prefer: "bottom", matchWidth: true });
    expect(place.top).toBe(244);
    expect(place.bottom).toBeUndefined();
    expect(place.left).toBe(40);
    expect(place.width).toBe(160);
    expect(place.maxHeight).toBe(240);
  });

  it("flips above when the bottom edge cannot hold the menu", () => {
    const low = { top: 520, left: 40, bottom: 556, width: 160 };
    const place = placeAnchoredOverlay(low, viewport, { prefer: "bottom" });
    expect(place.top).toBeUndefined();
    expect(place.bottom).toBe(viewport.height - low.top + 8);
    expect(place.maxHeight).toBeGreaterThan(160);
  });

  it("opens above a footer control and flips down when the top is cramped", () => {
    const high = { top: 24, left: 40, bottom: 60, width: 120 };
    const up = placeAnchoredOverlay(anchor, viewport, { prefer: "top" });
    expect(up.bottom).toBe(viewport.height - anchor.top + 8);

    const down = placeAnchoredOverlay(high, viewport, { prefer: "top" });
    expect(down.top).toBe(high.bottom + 8);
    expect(down.bottom).toBeUndefined();
  });

  it("keeps a wide panel inside the viewport", () => {
    const right = { top: 200, left: 700, bottom: 236, width: 80 };
    const place = placeAnchoredOverlay(right, viewport, { minWidth: 320 });
    expect(place.width).toBe(320);
    expect(place.left + place.width).toBeLessThanOrEqual(viewport.width - 8);
    expect(place.left).toBeGreaterThanOrEqual(8);
  });

  it("flips a menu that is taller than the room below it", () => {
    const pointer = { top: 400, left: 40, bottom: 400, width: 0 };
    expect(placeAnchoredOverlay(pointer, viewport, { maxHeight: 400 }).top).toBeDefined();
    const place = placeAnchoredOverlay(pointer, viewport, { maxHeight: 400, contentHeight: 300 });
    expect(place.top).toBeUndefined();
    expect(place.maxHeight).toBeGreaterThanOrEqual(300);
  });

  it("shrinks to the viewport on a narrow phone", () => {
    const phone = { width: 320, height: 640 };
    const place = placeAnchoredOverlay(
      { top: 400, left: 16, bottom: 436, width: 140 },
      phone,
      { minWidth: 320 }
    );
    expect(place.width).toBe(304);
    expect(place.left).toBe(8);
  });
});
