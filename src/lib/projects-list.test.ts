import { describe, expect, it } from "vitest";
import {
  ALL_CLIENTS_KEY,
  NO_CLIENT_KEY,
  buildProjectListRow,
  buildProjectListRows,
  filterProjectRows,
  groupProjectRowsByClient,
  isProjectArchived,
  projectIdForQuickTask,
  projectsForNewWork,
  projectIdForNewTask,
  projectIdForNewTimeLog,
  billableForProject,
} from "./projects-list";
import type { Client, Project, Session } from "./types";

const HOUR = 3600;

function atLocal(year: number, month: number, day: number, hour = 12): number {
  return new Date(year, month - 1, day, hour).getTime();
}

function project(partial: Partial<Project> = {}): Project {
  return {
    id: "p1",
    name: "Website rebuild",
    color: "indigo",
    billable: true,
    hourlyRate: 120,
    ...partial,
  };
}

function client(partial: Partial<Client> = {}): Client {
  return {
    id: "c1",
    name: "Acme Studio",
    hourlyRate: 100,
    ...partial,
  };
}

function session(partial: Partial<Session> = {}): Session {
  return {
    id: "s1",
    taskId: "t1",
    projectId: "p1",
    billable: true,
    startedAt: atLocal(2026, 9, 1, 9),
    endedAt: atLocal(2026, 9, 1, 11),
    durationSeconds: 2 * HOUR,
    paused: false,
    state: "confirmed",
    ...partial,
  };
}

describe("isProjectArchived", () => {
  it("treats archived flag and archived status as archived", () => {
    expect(isProjectArchived({ archived: true })).toBe(true);
    expect(isProjectArchived({ status: "archived" })).toBe(true);
    expect(isProjectArchived({ status: "active" })).toBe(false);
  });
});

describe("buildProjectListRow", () => {
  it("uses the project rate and splits billed from unbilled", () => {
    const row = buildProjectListRow(
      project({ billedThrough: "2026-09-01", clientId: "c1", budget: 1000 }),
      [client()],
      [
        session({ id: "billed", endedAt: atLocal(2026, 9, 1, 11) }),
        session({
          id: "open",
          startedAt: atLocal(2026, 9, 2, 9),
          endedAt: atLocal(2026, 9, 2, 12),
          durationSeconds: 3 * HOUR,
        }),
        session({ id: "draft", state: "draft", endedAt: atLocal(2026, 9, 3, 11) }),
      ]
    );

    expect(row.clientName).toBe("Acme Studio");
    expect(row.rate.dollarsPerHour).toBe(120);
    expect(row.trackedSeconds).toBe(5 * HOUR);
    expect(row.unbilledBillableSeconds).toBe(3 * HOUR);
    expect(row.unbilledEarningsCents).toBe(36000);
    expect(row.earnedCents).toBe(60000);
    expect(row.budgetHealth?.usedPct).toBe(60);
    expect(row.missingRate).toBe(false);
  });

  it("inherits the client rate and flags a billable project with no rate", () => {
    const inherited = buildProjectListRow(
      project({ hourlyRate: null, clientId: "c1" }),
      [client({ hourlyRate: 90 })],
      []
    );
    expect(inherited.rate.source).toBe("client");
    expect(inherited.missingRate).toBe(false);

    const missing = buildProjectListRow(
      project({ hourlyRate: null, clientId: undefined }),
      [],
      []
    );
    expect(missing.clientKey).toBe(NO_CLIENT_KEY);
    expect(missing.missingRate).toBe(true);
  });

  it("does not flag an internal project as missing a rate", () => {
    const row = buildProjectListRow(project({ billable: false, hourlyRate: null }), [], []);
    expect(row.missingRate).toBe(false);
  });

  it("counts each project's hours without mixing another project's sessions", () => {
    const rows = buildProjectListRows(
      [project({ id: "p1" }), project({ id: "p2", name: "Other" })],
      [],
      [
        session({ id: "a", projectId: "p1", durationSeconds: HOUR }),
        session({ id: "b", projectId: "p2", durationSeconds: 2 * HOUR }),
        session({ id: "loose", projectId: "", durationSeconds: 3 * HOUR }),
      ]
    );
    expect(rows.map((row) => row.trackedSeconds)).toEqual([HOUR, 2 * HOUR]);
  });
});

describe("filterProjectRows", () => {
  const rows = [
    buildProjectListRow(project({ id: "a", name: "Website rebuild", clientId: "c1" }), [client()], []),
    buildProjectListRow(
      project({ id: "b", name: "Brand system", clientId: "c1", hourlyRate: null }),
      [client({ hourlyRate: 0 })],
      []
    ),
    buildProjectListRow(project({ id: "c", name: "Internal ops", billable: false, clientId: undefined }), [], []),
    buildProjectListRow(project({ id: "d", name: "Old site", archived: true, clientId: "c1" }), [client()], []),
  ];

  it("searches project and client names and hides archived by default", () => {
    const visible = filterProjectRows(rows, {
      query: "acme",
      clientKey: ALL_CLIENTS_KEY,
      missingRateOnly: false,
      archived: false,
    });
    expect(visible.map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("filters by client, missing rate, and archived", () => {
    expect(
      filterProjectRows(rows, {
        query: "",
        clientKey: NO_CLIENT_KEY,
        missingRateOnly: false,
        archived: false,
      }).map((row) => row.id)
    ).toEqual(["c"]);

    expect(
      filterProjectRows(rows, {
        query: "",
        clientKey: ALL_CLIENTS_KEY,
        missingRateOnly: true,
        archived: false,
      }).map((row) => row.id)
    ).toEqual(["b"]);

    expect(
      filterProjectRows(rows, {
        query: "",
        clientKey: ALL_CLIENTS_KEY,
        missingRateOnly: false,
        archived: true,
      }).map((row) => row.id)
    ).toEqual(["d"]);
  });
});

describe("groupProjectRowsByClient", () => {
  it("sorts clients A–Z and puts No client last", () => {
    const groups = groupProjectRowsByClient([
      buildProjectListRow(project({ id: "z", name: "Zebra", clientId: undefined }), [], []),
      buildProjectListRow(project({ id: "b", name: "Beta", clientId: "c2" }), [client({ id: "c2", name: "Beta Co" })], []),
      buildProjectListRow(project({ id: "a2", name: "Later", clientId: "c1" }), [client()], []),
      buildProjectListRow(project({ id: "a1", name: "Alpha", clientId: "c1" }), [client()], []),
    ]);

    expect(groups.map((group) => group.label)).toEqual(["Acme Studio", "Beta Co", "No client"]);
    expect(groups[0].rows.map((row) => row.project.name)).toEqual(["Alpha", "Later"]);
  });
});

describe("projectsForNewWork", () => {
  it("hides archived projects unless that project is already selected", () => {
    const projects = [
      project({ id: "live", name: "Live" }),
      project({ id: "archived", name: "Old", archived: true, status: "archived" }),
    ];
    expect(projectsForNewWork(projects).map((row) => row.id)).toEqual(["live"]);
    expect(projectsForNewWork(projects, "archived").map((row) => row.id)).toEqual(["live", "archived"]);
  });
});

describe("projectIdForNewTask", () => {
  it("drops an archived or missing project so a new task does not land there", () => {
    const projects = [
      project({ id: "live", name: "Live" }),
      project({ id: "archived", name: "Old", archived: true, status: "archived" }),
    ];
    expect(projectIdForNewTask(projects, "live")).toBe("live");
    expect(projectIdForNewTask(projects, "archived")).toBe("");
    expect(projectIdForNewTask(projects, "gone")).toBe("gone");
    expect(projectIdForNewTask(projects, null)).toBe("");
  });
});

describe("projectIdForNewTimeLog", () => {
  it("does not move a new log onto another project when the filter is archived", () => {
    const projects = [
      project({ id: "live", name: "Live" }),
      project({ id: "archived", name: "Old", archived: true, status: "archived" }),
    ];
    expect(projectIdForNewTimeLog(projects, "live")).toBe("live");
    expect(projectIdForNewTimeLog(projects, "archived")).toBe("");
    expect(projectIdForNewTimeLog(projects, "_none")).toBe("");
    expect(projectIdForNewTimeLog(projects, null)).toBe("live");
  });

  it("keeps a new log on the filtered client", () => {
    const projects = [
      project({ id: "other", name: "Other", clientId: "client-b" }),
      project({ id: "mine", name: "Mine", clientId: "client-a" }),
      project({ id: "archived", name: "Old", clientId: "client-a", archived: true, status: "archived" }),
    ];
    expect(projectIdForNewTimeLog(projects, null, "client-a")).toBe("mine");
    expect(projectIdForNewTimeLog(projects, null, "client-missing")).toBe("");
    expect(projectIdForNewTimeLog(projects, "mine", "client-a")).toBe("mine");
  });
});

describe("projectIdForQuickTask", () => {
  it("prefers the selected live project and skips archived ones", () => {
    const projects = [
      project({ id: "archived", archived: true }),
      project({ id: "live", name: "Live" }),
      project({ id: "other", name: "Other" }),
    ];
    expect(projectIdForQuickTask(projects, "other")).toBe("other");
    expect(projectIdForQuickTask(projects, "archived")).toBe("live");
    expect(projectIdForQuickTask(projects, null)).toBe("live");
    expect(projectIdForQuickTask([project({ id: "gone", status: "archived" })], null)).toBe("");
    expect(projectIdForQuickTask([], null)).toBe("");
  });
});

describe("billableForProject", () => {
  it("follows the project flag and treats a missing project as internal", () => {
    const projects = [
      project({ id: "billable", billable: true }),
      project({ id: "internal", billable: false }),
    ];
    expect(billableForProject(projects, "billable")).toBe(true);
    expect(billableForProject(projects, "internal")).toBe(false);
    expect(billableForProject(projects, "gone")).toBe(false);
    expect(billableForProject(projects, "")).toBe(false);
    expect(billableForProject(projects, null)).toBe(false);
  });
});
