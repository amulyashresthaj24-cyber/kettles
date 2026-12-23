import { describe, expect, it } from "vitest";
import { fetchAllPages, PAGE_SIZE } from "./paging";

describe("fetchAllPages", () => {
  it("returns a single short page", async () => {
    const rows = await fetchAllPages(async () => ({ data: [{ id: 1 }, { id: 2 }], error: null }));
    expect(rows).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it("keeps reading until a short page", async () => {
    const pages: number[][] = [
      Array.from({ length: PAGE_SIZE }, (_, i) => i),
      [PAGE_SIZE, PAGE_SIZE + 1],
    ];
    let calls = 0;
    const rows = await fetchAllPages(async (from) => {
      calls += 1;
      const page = pages[from === 0 ? 0 : 1] ?? [];
      return { data: page.map((id) => ({ id })), error: null };
    });
    expect(calls).toBe(2);
    expect(rows).toHaveLength(PAGE_SIZE + 2);
    expect(rows.at(-1)).toEqual({ id: PAGE_SIZE + 1 });
  });

  it("stops at maxRows even when the last page is full", async () => {
    let calls = 0;
    const rows = await fetchAllPages(async () => {
      calls += 1;
      return { data: Array.from({ length: PAGE_SIZE }, (_, i) => ({ id: i })), error: null };
    }, PAGE_SIZE);
    expect(calls).toBe(1);
    expect(rows).toHaveLength(PAGE_SIZE);
  });

  it("throws the page error", async () => {
    await expect(
      fetchAllPages(async () => ({ data: null, error: new Error("boom") }))
    ).rejects.toThrow("boom");
  });
});
