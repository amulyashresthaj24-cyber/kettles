import { describe, expect, it } from "vitest";
import {
  bucketByDay,
  buildReportData,
  buildTimeLog,
  canonicalReportTag,
  computeTotals,
  pruneMissingReportFilters,
  isReportableSession,
  reportTagsInclude,
  rollupByClient,
  rollupByProject,
  rollupByTag,
  selectSessions,
  summarizeOlderUnbilled,
  uniqueReportTags,
} from "./data";
import type { Client, Project, Session, Task } from "@/lib/types";

const HOUR = 3600;

function atLocal(year: number, month: number, day: number, hour = 12): number {
  return new Date(year, month - 1, day, hour).getTime();
}

function project(partial: Partial<Project> = {}): Project {
  return {
    id: "p1",
    name: "Website",
    color: "indigo",
    billable: true,
    hourlyRate: 100,
    clientId: "c1",
    ...partial,
  };
}

function client(partial: Partial<Client> = {}): Client {
  return {
    id: "c1",
    name: "Acme",
    hourlyRate: 50,
    ...partial,
  };
}

function task(partial: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Homepage",
    urgency: "normal",
    status: "doing",
    createdAt: atLocal(2026, 9, 1),
    projectId: "p1",
    ...partial,
  };
}

function session(partial: Partial<Session> = {}): Session {
  return {
    id: "s1",
    taskId: "t1",
    projectId: "p1",
    billable: true,
    startedAt: atLocal(2026, 9, 10, 9),
    endedAt: atLocal(2026, 9, 10, 11),
    durationSeconds: 2 * HOUR,
    paused: false,
    state: "confirmed",
    ...partial,
  };
}

const september = {
  start: new Date(2026, 8, 1),
  end: new Date(2026, 8, 30, 23, 59, 59, 999),
  label: "September 2026",
  key: "2026-09",
};

const baseFilters = {
  range: september,
  projectId: null,
  clientId: null,
  tag: null,
  billable: "all" as const,
};

describe("selectSessions period attribution", () => {
  it("includes a session by endedAt, not startedAt", () => {
    const overnight = session({
      startedAt: atLocal(2026, 8, 31, 22),
      endedAt: atLocal(2026, 9, 1, 1),
      durationSeconds: 3 * HOUR,
    });
    const rows = selectSessions(
      { sessions: [overnight], projects: [project()], tasks: [task()], clients: [client()] },
      baseFilters
    );
    expect(rows).toHaveLength(1);
  });

  it("drops drafts and sessions that ended outside the range", () => {
    const rows = selectSessions(
      {
        sessions: [
          session({ id: "draft", state: "draft" }),
          session({
            id: "august",
            startedAt: atLocal(2026, 8, 20, 9),
            endedAt: atLocal(2026, 8, 20, 11),
          }),
        ],
        projects: [project()],
        tasks: [task()],
        clients: [client()],
      },
      baseFilters
    );
    expect(rows).toHaveLength(0);
  });
});

describe("computeTotals unbilled and missing rates", () => {
  const billed = session({
    id: "billed",
    startedAt: atLocal(2026, 9, 10, 9),
    endedAt: atLocal(2026, 9, 10, 12),
    durationSeconds: 3 * HOUR,
  });
  const open = session({
    id: "open",
    startedAt: atLocal(2026, 9, 20, 9),
    endedAt: atLocal(2026, 9, 20, 11),
    durationSeconds: 2 * HOUR,
  });
  const src = {
    sessions: [billed, open],
    projects: [project({ billedThrough: "2026-09-15" })],
    tasks: [task()],
    clients: [client()],
  };

  it("counts only still-open billable time as unbilled earnings", () => {
    const totals = computeTotals(selectSessions(src, baseFilters));
    expect(totals.totalSeconds).toBe(5 * HOUR);
    expect(totals.earningsCents).toBe(50000);
    expect(totals.unbilledSeconds).toBe(2 * HOUR);
    expect(totals.unbilledBillableSeconds).toBe(2 * HOUR);
    expect(totals.unbilledEarningsCents).toBe(20000);
  });

  it("zeros unbilled totals when the billed filter is already billed", () => {
    const totals = computeTotals(selectSessions(src, { ...baseFilters, billed: "billed" }));
    expect(totals.unbilledSeconds).toBe(0);
    expect(totals.unbilledEarningsCents).toBe(0);
    expect(totals.earningsCents).toBe(30000);
  });

  it("names billable projects that have no rate", () => {
    const totals = computeTotals(
      selectSessions(
        {
          sessions: [open],
          projects: [project({ hourlyRate: null, clientId: null })],
          tasks: [task()],
          clients: [],
        },
        baseFilters
      )
    );
    expect(totals.earningsCents).toBe(0);
    expect(totals.missingRateProjects).toEqual([{ id: "p1", name: "Website" }]);
  });

  it("does not flag a non-billable session with no rate", () => {
    const totals = computeTotals(
      selectSessions(
        {
          sessions: [session({ billable: false })],
          projects: [project({ hourlyRate: null, clientId: null })],
          tasks: [task()],
          clients: [],
        },
        baseFilters
      )
    );
    expect(totals.missingRateProjects).toEqual([]);
  });
});

describe("project and client unbilled rollups", () => {
  const src = {
    sessions: [
      session({
        id: "billed",
        endedAt: atLocal(2026, 9, 10, 12),
        durationSeconds: 3 * HOUR,
      }),
      session({
        id: "open",
        startedAt: atLocal(2026, 9, 20, 9),
        endedAt: atLocal(2026, 9, 20, 11),
        durationSeconds: 2 * HOUR,
      }),
    ],
    projects: [project({ billedThrough: "2026-09-15" })],
    tasks: [task()],
    clients: [client()],
  };

  it("rolls unbilled hours onto the project and client", () => {
    const rows = selectSessions(src, baseFilters);
    const projects = rollupByProject(rows);
    const clients = rollupByClient(rows);
    expect(projects[0].unbilledSeconds).toBe(2 * HOUR);
    expect(projects[0].unbilledEarningsCents).toBe(20000);
    expect(clients[0].name).toBe("Acme");
    expect(clients[0].unbilledEarningsCents).toBe(20000);
  });
});

describe("summarizeOlderUnbilled", () => {
  it("counts unbilled time that ended before the range", () => {
    const older = summarizeOlderUnbilled(
      {
        sessions: [
          session({
            id: "august",
            startedAt: atLocal(2026, 8, 20, 9),
            endedAt: atLocal(2026, 8, 20, 11),
          }),
          session({
            id: "september",
            startedAt: atLocal(2026, 9, 20, 9),
            endedAt: atLocal(2026, 9, 20, 11),
          }),
        ],
        projects: [project()],
        tasks: [task()],
        clients: [client()],
      },
      baseFilters
    );
    expect(older.sessionCount).toBe(1);
    expect(older.seconds).toBe(2 * HOUR);
    expect(older.earningsCents).toBe(20000);
  });

  it("ignores older time that is already billed", () => {
    const older = summarizeOlderUnbilled(
      {
        sessions: [
          session({
            id: "august",
            startedAt: atLocal(2026, 8, 20, 9),
            endedAt: atLocal(2026, 8, 20, 11),
          }),
        ],
        projects: [project({ billedThrough: "2026-08-31" })],
        tasks: [task()],
        clients: [client()],
      },
      baseFilters
    );
    expect(older.sessionCount).toBe(0);
  });
});

describe("buildReportData", () => {
  it("exposes unbilled totals on the same pipeline as the page", () => {
    const data = buildReportData(
      {
        sessions: [
          session({
            id: "open",
            notes: [{ id: "n1", timestamp: atLocal(2026, 9, 20, 10), text: "Hero copy" }],
          }),
        ],
        projects: [project()],
        tasks: [task()],
        clients: [client()],
      },
      baseFilters
    );
    expect(data.totals.unbilledEarningsCents).toBe(20000);
    expect(data.timeLog[0].description).toBe("Hero copy");
    expect(data.clients[0].unbilledSeconds).toBe(2 * HOUR);
  });
});

describe("report helpers", () => {
  it("treats only confirmed ended sessions as reportable", () => {
    expect(isReportableSession(session())).toBe(true);
    expect(isReportableSession(session({ endedAt: undefined, state: "running" }))).toBe(false);
    expect(isReportableSession(session({ state: "draft" }))).toBe(false);
    expect(isReportableSession(session({ state: undefined, isDraft: true }))).toBe(false);
  });

  it("keeps companion tags on a session whose task has none", () => {
    const rows = selectSessions(
      {
        sessions: [session({ id: "companion", selectedTags: ["design"] })],
        projects: [project()],
        tasks: [task({ tags: [] })],
        clients: [client()],
      },
      { ...baseFilters, tag: "design" }
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].tags).toEqual(["design"]);
  });

  it("keeps hours when the companion tag and the task tag differ only by case", () => {
    const rows = selectSessions(
      {
        sessions: [session({ id: "companion", selectedTags: ["design"] })],
        projects: [project()],
        tasks: [task({ tags: ["Design"] })],
        clients: [client()],
      },
      { ...baseFilters, tag: "design" }
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].tags).toEqual(["Design"]);
    expect(reportTagsInclude(rows[0].tags, "DESIGN")).toBe(true);
    expect(uniqueReportTags(["Design", "design", " ops "])).toEqual(["Design", "ops"]);
    expect(canonicalReportTag(["design"], "Design")).toBe("design");
  });

  it("rolls Design and design into one tag bucket", () => {
    const rows = selectSessions(
      {
        sessions: [
          session({ id: "upper", taskId: "t1" }),
          session({ id: "lower", taskId: "t2", billable: false }),
        ],
        projects: [project()],
        tasks: [task({ id: "t1", tags: ["Design"] }), task({ id: "t2", tags: ["design"] })],
        clients: [client()],
      },
      baseFilters
    );
    const rollup = rollupByTag(rows);
    expect(rollup).toHaveLength(1);
    expect(rollup[0].tag).toBe("Design");
    expect(rollup[0].seconds).toBe(4 * HOUR);
    expect(rollup[0].sessionCount).toBe(2);
  });

  it("puts untagged time in its own tag bucket", () => {
    const rows = selectSessions(
      {
        sessions: [session({ id: "plain" }), session({ id: "tagged" })],
        projects: [project()],
        tasks: [task({ tags: ["design"] }), task({ id: "t2", tags: [] })],
        clients: [client()],
      },
      baseFilters
    );
    // selectSessions attaches tags from the task; rebuild with explicit tags.
    const tagged = rows.map((row) =>
      row.session.id === "tagged" ? { ...row, tags: ["design"] } : { ...row, tags: [] }
    );
    const rollup = rollupByTag(tagged);
    expect(rollup.map((entry) => entry.tag).sort()).toEqual(["Untagged", "design"]);
  });

  it("lands a session on its endedAt day", () => {
    const rows = selectSessions(
      {
        sessions: [session()],
        projects: [project()],
        tasks: [task()],
        clients: [client()],
      },
      baseFilters
    );
    const buckets = bucketByDay(rows, september);
    const day = buckets.find((bucket) => bucket.seconds > 0);
    expect(day?.seconds).toBe(2 * HOUR);
  });

  it("sorts the time log by the day the session ended", () => {
    const rows = selectSessions(
      {
        sessions: [
          session({
            id: "morning",
            startedAt: atLocal(2026, 9, 10, 9),
            endedAt: atLocal(2026, 9, 10, 11),
            durationSeconds: 2 * HOUR,
          }),
          session({
            id: "overnight",
            startedAt: atLocal(2026, 9, 9, 22),
            endedAt: atLocal(2026, 9, 10, 12),
            durationSeconds: 14 * HOUR,
          }),
        ],
        projects: [project()],
        tasks: [task()],
        clients: [client()],
      },
      baseFilters
    );
    expect(buildTimeLog(rows, "date_asc").map((row) => row.id)).toEqual(["morning", "overnight"]);
    expect(buildTimeLog(rows, "date_desc").map((row) => row.id)).toEqual(["overnight", "morning"]);
  });

  it("sorts the time log by duration", () => {
    const rows = selectSessions(
      {
        sessions: [
          session({ id: "short", durationSeconds: HOUR, endedAt: atLocal(2026, 9, 10, 10) }),
          session({ id: "long", durationSeconds: 3 * HOUR, endedAt: atLocal(2026, 9, 11, 12) }),
        ],
        projects: [project()],
        tasks: [task()],
        clients: [client()],
      },
      baseFilters
    );
    expect(buildTimeLog(rows, "dur_desc").map((row) => row.id)).toEqual(["long", "short"]);
  });

  it("buckets a shared week on the owner's calendar, not the viewer's", () => {
    // 2026-W51 in America/New_York. Sunday 23:00 there is already Monday in UTC+5:45 and in UTC.
    const startMs = Date.parse("2026-12-14T05:00:00.000Z");
    const endMs = Date.parse("2026-12-21T04:59:59.999Z");
    const endedAt = Date.parse("2026-12-21T04:00:00.000Z");
    const range = { start: new Date(startMs), end: new Date(endMs), label: "week", key: "2026-W51" };
    const rows = selectSessions(
      {
        sessions: [
          session({
            startedAt: endedAt - HOUR * 1000,
            endedAt,
            durationSeconds: HOUR,
          }),
        ],
        projects: [project()],
        tasks: [task()],
        clients: [client()],
      },
      { range, projectId: null, clientId: null, tag: null, billable: "all", timeZone: "America/New_York" }
    );
    const data = buildReportData(
      {
        sessions: [
          session({
            startedAt: endedAt - HOUR * 1000,
            endedAt,
            durationSeconds: HOUR,
          }),
        ],
        projects: [project()],
        tasks: [task()],
        clients: [client()],
      },
      { range, projectId: null, clientId: null, tag: null, billable: "all", timeZone: "America/New_York" }
    );
    expect(rows).toHaveLength(1);
    expect(data.series).toHaveLength(7);
    expect(data.series.filter((bucket) => bucket.seconds > 0).map((bucket) => bucket.label)).toEqual(["Dec 20"]);
    expect(data.weekday.filter((bucket) => bucket.seconds > 0).map((bucket) => bucket.label)).toEqual(["Sun"]);
    expect(data.hourOfDay.filter((bucket) => bucket.seconds > 0).map((bucket) => bucket.label)).toEqual(["10pm"]);
  });
});

describe("pruneMissingReportFilters", () => {
  it("clears a project, client, or tag that is no longer in the workspace", () => {
    expect(
      pruneMissingReportFilters(
        { projectId: "gone", clientId: "gone", tag: "gone" },
        [{ id: "p1" }],
        [{ id: "c1" }],
        ["design"]
      )
    ).toEqual({ projectId: null, clientId: null, tag: null });
  });

  it("keeps a live filter and rewrites a tag to the menu spelling", () => {
    expect(
      pruneMissingReportFilters(
        { projectId: "p1", clientId: "c1", tag: "Design" },
        [{ id: "p1" }],
        [{ id: "c1" }],
        ["design"]
      )
    ).toEqual({ projectId: "p1", clientId: "c1", tag: "design" });
  });
});
