import { beforeEach, describe, expect, it } from "vitest";
import { targetTaskIds, useTaskUi } from "./task-ui";

const ui = () => useTaskUi.getState();

beforeEach(() => {
  ui().clearSelection();
  ui().focus(null);
  ui().setOrder(["a", "b", "c", "d"]);
});

describe("task selection", () => {
  it("acts on the selection before the focused row", () => {
    ui().focus("a");
    expect(targetTaskIds()).toEqual(["a"]);
    ui().toggleSelected("c");
    ui().focus("a");
    expect(targetTaskIds()).toEqual(["c"]);
  });

  it("extends from where the selection started, and shrinks back", () => {
    ui().toggleSelected("b");
    ui().extendTo("d");
    expect(ui().selectedIds).toEqual(["b", "c", "d"]);
    ui().extendTo("c");
    expect(ui().selectedIds).toEqual(["b", "c"]);
    ui().extendTo("a");
    expect(ui().selectedIds).toEqual(["a", "b"]);
  });

  it("drops rows that leave the screen", () => {
    ui().selectAll();
    ui().focus("d");
    ui().setOrder(["a", "b"]);
    expect(ui().selectedIds).toEqual(["a", "b"]);
    expect(ui().focusedId).toBeNull();
  });
});
