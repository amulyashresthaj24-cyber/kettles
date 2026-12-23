import { describe, expect, it } from "vitest";
import { groupBy, indexById } from "./collections";

describe("indexById", () => {
  it("maps the last row for a repeated id", () => {
    const map = indexById([
      { id: "a", name: "one" },
      { id: "b", name: "two" },
      { id: "a", name: "three" },
    ]);
    expect(map.get("a")?.name).toBe("three");
    expect(map.get("b")?.name).toBe("two");
    expect(map.size).toBe(2);
  });
});

describe("groupBy", () => {
  it("keeps insertion order inside each group", () => {
    const groups = groupBy(
      [
        { id: "1", projectId: "p" },
        { id: "2", projectId: "q" },
        { id: "3", projectId: "p" },
      ],
      (row) => row.projectId
    );
    expect(groups.get("p")?.map((row) => row.id)).toEqual(["1", "3"]);
    expect(groups.get("q")?.map((row) => row.id)).toEqual(["2"]);
  });
});
