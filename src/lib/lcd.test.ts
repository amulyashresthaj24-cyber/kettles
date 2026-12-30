import { describe, expect, it } from "vitest";
import { kettleHeat, WARM } from "./kettle-heat";
import { dayStrip, litBlocks, weekDays } from "./lcd";
import type { Session } from "./types";

const day = new Date(2026, 11, 22).getTime();
const at = (hour: number, minute = 0) => day + (hour * 60 + minute) * 60_000;

function session(from: number, to: number, over: Partial<Session> = {}): Session {
  return {
    id: `s${from}`, taskId: "t", projectId: "p", billable: true, startedAt: from, endedAt: to,
    durationSeconds: (to - from) / 1000, paused: false, state: "confirmed", timelineVersion: 2, ...over,
  };
}

describe("kettleHeat", () => {
  const run = (elapsed: number, planned = 3600) => kettleHeat({ elapsed, planned, paused: false });

  it("is cold with nothing on, and warm once there is work logged", () => {
    expect(kettleHeat(null)).toBe(0);
    expect(kettleHeat(null, true)).toBe(WARM);
  });

  it("climbs with the plan and only boils when the plan is used up", () => {
    expect(run(600)).toBeLessThan(run(1800));
    expect(run(3599)).toBeLessThan(1);
    expect(run(3600)).toBe(1);
    expect(run(9000)).toBe(1);
  });

  it("simmers without a plan, and comes off the heat when paused", () => {
    expect(run(7200, 0)).toBeCloseTo(0.7);
    expect(kettleHeat({ elapsed: 5000, planned: 3600, paused: true })).toBeLessThan(WARM);
  });
});

describe("dayStrip", () => {
  it("shows a normal working day when nothing is logged", () => {
    const strip = dayStrip([], day, at(9));
    expect([strip.fromHour, strip.toHour]).toEqual([7, 21]);
    expect(strip.cells).toHaveLength(14 * 6);
    expect(new Set(strip.cells)).toEqual(new Set(["off"]));
    expect(strip.gap).toBeNull();
  });

  it("stretches to fit early and late work", () => {
    const strip = dayStrip([session(at(5, 30), at(6)), session(at(22), at(22, 30))], day, at(23));
    expect([strip.fromHour, strip.toHour]).toEqual([5, 23]);
  });

  it("lights the right cells, and at least one for a short session", () => {
    const strip = dayStrip([session(at(9), at(9, 30)), session(at(11), at(11, 2))], day, at(12));
    const lit = strip.cells.map((cell, i) => (cell === "billable" ? i : -1)).filter((i) => i >= 0);
    expect(lit).toEqual([12, 13, 14, 24]);
    expect(lit.map((i) => strip.owners[i])).toEqual([0, 0, 0, 1]);
    expect(strip.owners[0]).toBe(-1);
  });

  it("tells billable, internal, draft and live time apart", () => {
    const strip = dayStrip([
      session(at(8), at(8, 20)),
      session(at(9), at(9, 20), { billable: false }),
      session(at(10), at(10, 20), { state: "draft" }),
      session(at(13), at(13, 20), { state: undefined, isDraft: true }),
      session(at(11), 0, { endedAt: undefined, state: "running", durationSeconds: 0 }),
      session(at(12), at(12, 20), { state: "discarded" }),
    ], day, at(11, 20));
    expect([6, 12, 18, 24, 30, 36].map((i) => strip.cells[i])).toEqual(["billable", "internal", "draft", "live", "off", "draft"]);
  });

  it("clips a session that ran past midnight", () => {
    const strip = dayStrip([session(at(-1), at(1))], day, at(9));
    expect(strip.fromHour).toBe(0);
    expect(strip.blocks[0].start).toBe(day);
  });

  it("lights 9am on the wall clock when the local day is not 24 hours", () => {
    const spring = new Date(2026, 2, 8).getTime();
    const nine = new Date(2026, 2, 8, 9, 0).getTime();
    const strip = dayStrip([session(nine, nine + 30 * 60_000)], spring, new Date(2026, 2, 8, 12).getTime());
    const lit = strip.cells.map((cell, i) => (cell === "billable" ? i : -1)).filter((i) => i >= 0);
    expect(strip.fromHour).toBe(7);
    expect(lit).toEqual([12, 13, 14]);
  });

  it("finds the longest hole, ignoring short breaks and overlaps", () => {
    const strip = dayStrip([
      session(at(9), at(11)),
      session(at(9, 30), at(10)),
      session(at(11, 20), at(12)),
      session(at(13, 30), at(14)),
    ], day, at(15));
    expect(strip.gap).toEqual({ start: at(12), end: at(13, 30) });
  });
});

describe("weekDays", () => {
  it("splits billable from internal on the day the work ended", () => {
    const monday = new Date(2026, 11, 21).getTime();
    const days = weekDays([
      session(at(9), at(10)),
      session(at(10), at(10, 30), { billable: false }),
      session(at(11), at(12), { state: "draft" }),
      session(at(12), at(13), { state: undefined, isDraft: true }),
    ], monday);
    expect(days).toHaveLength(7);
    expect(days[1]).toMatchObject({ billable: 3600, internal: 1800 });
    expect(days[0]).toMatchObject({ billable: 0, internal: 0 });
  });
});

describe("litBlocks", () => {
  it("never rounds some down to none, or most up to all", () => {
    expect(litBlocks(0, 20)).toBe(0);
    expect(litBlocks(0.001, 20)).toBe(1);
    expect(litBlocks(0.999, 20)).toBe(19);
    expect(litBlocks(1.4, 20)).toBe(20);
  });
});
