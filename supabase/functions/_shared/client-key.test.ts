import { describe, expect, it } from "vitest";
import { isUniqueViolation, readClientKey } from "./client-key";

describe("readClientKey", () => {
  it("accepts a local row id", () => {
    expect(readClientKey("k3j4h5g6f7d8s9a0")).toBe("k3j4h5g6f7d8s9a0");
    expect(readClientKey("  task-1  ")).toBe("task-1");
  });

  it("rejects blanks, long keys, and filter punctuation", () => {
    expect(readClientKey("")).toBeNull();
    expect(readClientKey("a".repeat(65))).toBeNull();
    expect(readClientKey("abc,def")).toBeNull();
    expect(readClientKey(12)).toBeNull();
  });
});

describe("isUniqueViolation", () => {
  it("recognizes a Postgres unique violation", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(isUniqueViolation({ code: "23503" })).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });
});
