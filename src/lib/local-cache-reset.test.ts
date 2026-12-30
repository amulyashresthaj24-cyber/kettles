import { describe, expect, it, vi } from "vitest";
import { preferencesSavedBeforeLocalReset } from "./local-cache-reset";

describe("preferencesSavedBeforeLocalReset", () => {
  it("allows the cache wipe after unsaved settings reach the server", async () => {
    let dirty = true;
    const flush = vi.fn(async () => {
      dirty = false;
    });

    await expect(preferencesSavedBeforeLocalReset(flush, () => dirty)).resolves.toBe(true);
    expect(flush).toHaveBeenCalledTimes(1);
  });

  it("refuses the cache wipe when settings are still unsaved", async () => {
    const flush = vi.fn(async () => undefined);

    await expect(preferencesSavedBeforeLocalReset(flush, () => true)).resolves.toBe(false);
    expect(flush).toHaveBeenCalledTimes(1);
  });
});
