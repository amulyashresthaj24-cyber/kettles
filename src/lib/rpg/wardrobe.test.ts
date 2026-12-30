import { describe, expect, it } from "vitest";
import { DEFAULT_APPEARANCE, DEFAULT_EQUIPPED } from "./catalog";
import { resolveLook } from "./wardrobe";

describe("resolveLook", () => {
  it("drops an unknown appearance value", () => {
    const look = resolveLook({ hairStyle: "not-a-style" as never });
    expect(look.appearance.hairStyle).toBe(DEFAULT_APPEARANCE.hairStyle);
  });

  it("rejects a catalog id equipped in the wrong slot", () => {
    const look = resolveLook(undefined, { topOutfit: DEFAULT_EQUIPPED.shoes });
    expect(look.equipped.topOutfit).toBe(DEFAULT_EQUIPPED.topOutfit);
  });

  it("keeps a valid equipped item", () => {
    const look = resolveLook(undefined, { shoes: DEFAULT_EQUIPPED.shoes });
    expect(look.equipped.shoes).toBe(DEFAULT_EQUIPPED.shoes);
  });
});
