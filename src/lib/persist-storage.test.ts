import { beforeEach, describe, expect, it, vi } from "vitest";
import { createDeferredStorage } from "./persist-storage";
import { getStorageHealth, reportStorageWrite } from "./storage-health";

const memStore = new Map<string, string>();
let writes = 0;
let quotaFull = false;

vi.stubGlobal("localStorage", {
  getItem: (k: string) => memStore.get(k) ?? null,
  setItem: (k: string, v: string) => {
    if (quotaFull) {
      const error = new Error("The quota has been exceeded.");
      error.name = "QuotaExceededError";
      throw error;
    }
    writes += 1;
    memStore.set(k, v);
  },
  removeItem: (k: string) => void memStore.delete(k),
});

type Slice = { sessions: number[]; activeSessionId: string | null };

beforeEach(() => {
  memStore.clear();
  writes = 0;
  quotaFull = false;
  reportStorageWrite(true);
  vi.useFakeTimers();
});

describe("createDeferredStorage", () => {
  it("coalesces a burst of writes into one", () => {
    const storage = createDeferredStorage<Slice>(250);
    const sessions = [1, 2, 3];
    storage.setItem("k", { state: { sessions, activeSessionId: null }, version: 0 });
    storage.setItem("k", { state: { sessions, activeSessionId: "a" }, version: 0 });
    storage.setItem("k", { state: { sessions, activeSessionId: "b" }, version: 0 });
    expect(writes).toBe(0);
    vi.advanceTimersByTime(250);
    expect(writes).toBe(1);
    expect(JSON.parse(memStore.get("k")!).state.activeSessionId).toBe("b");
  });

  it("skips the write when no persisted field changed", () => {
    const storage = createDeferredStorage<Slice>(250);
    const sessions = [1, 2, 3];
    storage.setItem("k", { state: { sessions, activeSessionId: null }, version: 0 });
    vi.advanceTimersByTime(250);
    // A new object with the same field references, as `partialize` makes on
    // every unrelated `set` (a loading flag, a selection).
    storage.setItem("k", { state: { sessions, activeSessionId: null }, version: 0 });
    vi.advanceTimersByTime(250);
    expect(writes).toBe(1);
  });

  it("writes again once a field is replaced", () => {
    const storage = createDeferredStorage<Slice>(250);
    storage.setItem("k", { state: { sessions: [1], activeSessionId: null }, version: 0 });
    vi.advanceTimersByTime(250);
    storage.setItem("k", { state: { sessions: [1, 2], activeSessionId: null }, version: 0 });
    vi.advanceTimersByTime(250);
    expect(writes).toBe(2);
  });

  it("writes immediately on flush", () => {
    const storage = createDeferredStorage<Slice>(250);
    storage.setItem("k", { state: { sessions: [1], activeSessionId: null }, version: 0 });
    storage.flush();
    expect(writes).toBe(1);
  });

  it("reports a full storage instead of throwing", () => {
    const storage = createDeferredStorage<Slice>(250);
    quotaFull = true;
    expect(() => {
      storage.setItem("k", { state: { sessions: [1], activeSessionId: null }, version: 0 });
      storage.flush();
    }).not.toThrow();
    expect(getStorageHealth()).toBe("full");

    quotaFull = false;
    storage.setItem("k", { state: { sessions: [1, 2], activeSessionId: null }, version: 0 });
    storage.flush();
    expect(getStorageHealth()).toBe("ok");
  });

  it("drops a pending write when the key is removed", () => {
    const storage = createDeferredStorage<Slice>(250);
    storage.setItem("k", { state: { sessions: [1], activeSessionId: null }, version: 0 });
    storage.removeItem("k");
    vi.advanceTimersByTime(250);
    expect(memStore.has("k")).toBe(false);
  });

  it("reads back what it wrote", () => {
    const storage = createDeferredStorage<Slice>(250);
    storage.setItem("k", { state: { sessions: [7], activeSessionId: "x" }, version: 0 });
    storage.flush();
    expect(storage.getItem("k")).toEqual({ state: { sessions: [7], activeSessionId: "x" }, version: 0 });
  });
});
