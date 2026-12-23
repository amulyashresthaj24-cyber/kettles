import { describe, expect, it } from "vitest";
import {
  CHARACTER_CATALOG,
  DEFAULT_APPEARANCE,
  DEFAULT_EQUIPPED,
  getStarterItemIds,
  levelProgressFromXp,
  validateEquippedPatch,
} from "./index";
import {
  SERVER_CHARACTER_CATALOG,
  SERVER_DEFAULT_APPEARANCE,
  SERVER_DEFAULT_EQUIPPED,
  SERVER_STARTER_ITEM_IDS,
  serverLevelFromXp,
  validateServerEquippedPatch,
} from "../../../supabase/functions/_shared/character-catalog";

describe("Client / Edge-function RPG catalog parity", () => {
  it("keeps client CHARACTER_CATALOG and server SERVER_CHARACTER_CATALOG strictly in sync", () => {
    const clientSummary = CHARACTER_CATALOG.map((item) => ({
      id: item.id,
      name: item.name,
      slot: item.slot,
      acquisition: item.acquisition,
      priceGold: item.priceGold ?? null,
      minLevel: item.minLevel ?? null,
    }));
    const serverSummary = SERVER_CHARACTER_CATALOG.map((item) => ({
      id: item.id,
      name: item.name,
      slot: item.slot,
      acquisition: item.acquisition,
      priceGold: item.priceGold ?? null,
      minLevel: item.minLevel ?? null,
    }));

    expect(serverSummary).toEqual(clientSummary);
    expect(
      SERVER_CHARACTER_CATALOG.map((item) => item.momentumBonus ?? 0)
    ).toEqual(CHARACTER_CATALOG.map((item) => item.statBonus?.momentum ?? 0));
    expect(SERVER_STARTER_ITEM_IDS).toEqual(getStarterItemIds());
    expect(SERVER_DEFAULT_APPEARANCE).toEqual(DEFAULT_APPEARANCE);
    expect(SERVER_DEFAULT_EQUIPPED).toEqual(DEFAULT_EQUIPPED);
  });

  it("matches client and server level calculations across XP milestones", () => {
    for (const xp of [0, 50, 99, 100, 259, 260, 500, 1200, 5000, 25000]) {
      expect(serverLevelFromXp(xp)).toBe(levelProgressFromXp(xp).level);
    }
  });

  it("validates equipped loadouts identically on client and server", () => {
    const starters = getStarterItemIds();
    expect(validateEquippedPatch(DEFAULT_EQUIPPED, starters)).toBeNull();
    expect(validateServerEquippedPatch({ ...DEFAULT_EQUIPPED }, starters)).toBeNull();

    // Unowned shop item must be rejected on both sides
    expect(validateEquippedPatch({ headwear: "head_cap" }, starters)).not.toBeNull();
    expect(validateServerEquippedPatch({ headwear: "head_cap" }, starters)).not.toBeNull();

    // Wrong slot assignment must be rejected on both sides
    expect(validateEquippedPatch({ headwear: "top_hoodie" }, starters)).not.toBeNull();
    expect(validateServerEquippedPatch({ headwear: "top_hoodie" }, starters)).not.toBeNull();

    // Equipping starter "none" item clears visual slot validly
    expect(validateEquippedPatch({ headwear: "head_none" }, starters)).toBeNull();
    expect(validateServerEquippedPatch({ headwear: "head_none" }, starters)).toBeNull();
  });
});
