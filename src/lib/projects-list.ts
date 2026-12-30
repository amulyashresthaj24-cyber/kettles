/**
 * Projects list math: client grouping, search, and the billing columns
 * Toggl / Harvest / Clockify put on the projects home.
 *
 * Pure. No store, no network. Same session rule as the report: confirmed
 * sessions with an end time.
 */

import { summarizeProjectBilled } from "./billed";
import { lifetimeBudgetHealth, type LifetimeBudgetHealth } from "./budget";
import { getProjectClient } from "./clients";
import { resolveHourlyRate, type ResolvedRate } from "./rates";
import type { Client, Project, Session } from "./types";

export const NO_CLIENT_KEY = "__none__";
export const NO_CLIENT_LABEL = "No client";
export const ALL_CLIENTS_KEY = "all";

export function isProjectArchived(project: Pick<Project, "archived" | "status">): boolean {
  return !!project.archived || project.status === "archived";
}

/** Live projects for new work. Keep the current project so an edit does not blank the field. */
export function projectsForNewWork<T extends Pick<Project, "id" | "archived" | "status">>(
  projects: readonly T[],
  keepId?: string | null
): T[] {
  return projects.filter((project) => !isProjectArchived(project) || project.id === keepId);
}

/** Preferred project for a new task. An archived project is not a place for new work. */
export function projectIdForNewTask(
  projects: Array<Pick<Project, "id" | "archived" | "status">>,
  preferredId?: string | null
): string {
  if (!preferredId) return "";
  const project = projects.find((row) => row.id === preferredId);
  if (project && isProjectArchived(project)) return "";
  return preferredId;
}

/** Preferred project for a new time log. An archived or missing filter does not fall through to another project. */
export function projectIdForNewTimeLog(
  projects: Array<Pick<Project, "id" | "archived" | "status" | "clientId">>,
  preferredId?: string | null,
  clientId?: string | null
): string {
  const live = projects.filter(
    (project) => !isProjectArchived(project) && (!clientId || project.clientId === clientId)
  );
  if (preferredId === "_none") return "";
  if (preferredId) return live.some((project) => project.id === preferredId) ? preferredId : "";
  return live[0]?.id ?? "";
}

/** New timer hours follow the project's billable flag. No project is internal. */
export function billableForProject(
  projects: Array<Pick<Project, "id" | "billable">>,
  projectId?: string | null
): boolean {
  if (!projectId) return false;
  return projects.find((project) => project.id === projectId)?.billable === true;
}

/** Project for a task created outside the task list, such as a pet note. */
export function projectIdForQuickTask(
  projects: Array<Pick<Project, "id" | "archived" | "status">>,
  selectedProjectId?: string | null
): string {
  const live = projects.filter((project) => !isProjectArchived(project));
  if (selectedProjectId && live.some((project) => project.id === selectedProjectId)) {
    return selectedProjectId;
  }
  return live[0]?.id || "";
}

export interface ProjectListRow {
  id: string;
  project: Project;
  client?: Client;
  clientKey: string;
  clientName: string;
  rate: ResolvedRate;
  trackedSeconds: number;
  billableSeconds: number;
  unbilledSeconds: number;
  unbilledBillableSeconds: number;
  unbilledEarningsCents: number;
  earnedCents: number;
  budgetHealth: LifetimeBudgetHealth | null;
  missingRate: boolean;
}

export function buildProjectListRow(
  project: Project,
  clients: Client[],
  sessions: Session[]
): ProjectListRow {
  const client = getProjectClient(project, clients);
  const rate = resolveHourlyRate(project, client);
  const summary = summarizeProjectBilled(sessions, project, client);
  const trackedSeconds = summary.billedSeconds + summary.unbilledSeconds;
  const billableSeconds = summary.billedBillableSeconds + summary.unbilledBillableSeconds;
  const earnedCents = summary.billedEarningsCents + summary.unbilledEarningsCents;
  const budgetHealth =
    project.budget && project.budget > 0
      ? lifetimeBudgetHealth({
          budgetDollars: project.budget,
          earnedCents,
          dollarsPerHour: rate.dollarsPerHour,
        })
      : null;

  return {
    id: project.id,
    project,
    client,
    clientKey: client?.id ?? NO_CLIENT_KEY,
    clientName: client?.name ?? NO_CLIENT_LABEL,
    rate,
    trackedSeconds,
    billableSeconds,
    unbilledSeconds: summary.unbilledSeconds,
    unbilledBillableSeconds: summary.unbilledBillableSeconds,
    unbilledEarningsCents: summary.unbilledEarningsCents,
    earnedCents,
    budgetHealth,
    missingRate: !!project.billable && rate.source === "none",
  };
}

export function buildProjectListRows(
  projects: Project[],
  clients: Client[],
  sessions: Session[]
): ProjectListRow[] {
  const sessionsByProject = new Map<string, Session[]>();
  for (const session of sessions) {
    if (!session.projectId) continue;
    const bucket = sessionsByProject.get(session.projectId);
    if (bucket) bucket.push(session);
    else sessionsByProject.set(session.projectId, [session]);
  }
  return projects.map((project) =>
    buildProjectListRow(project, clients, sessionsByProject.get(project.id) ?? [])
  );
}

export interface ProjectListFilters {
  query: string;
  /** `all`, a client id, or `NO_CLIENT_KEY`. */
  clientKey: string;
  missingRateOnly: boolean;
  archived: boolean;
}

export function filterProjectRows(
  rows: ProjectListRow[],
  filters: ProjectListFilters
): ProjectListRow[] {
  const query = filters.query.trim().toLowerCase();

  return rows.filter((row) => {
    const archived = isProjectArchived(row.project);
    if (filters.archived ? !archived : archived) return false;
    if (filters.clientKey !== ALL_CLIENTS_KEY && row.clientKey !== filters.clientKey) {
      return false;
    }
    if (filters.missingRateOnly && !row.missingRate) return false;
    if (!query) return true;
    return (
      row.project.name.toLowerCase().includes(query) ||
      row.clientName.toLowerCase().includes(query)
    );
  });
}

export interface ProjectListGroup {
  key: string;
  label: string;
  rows: ProjectListRow[];
}

/** Client A–Z, with projects that have no client last. */
export function groupProjectRowsByClient(rows: ProjectListRow[]): ProjectListGroup[] {
  const map = new Map<string, ProjectListRow[]>();
  for (const row of rows) {
    const list = map.get(row.clientKey);
    if (list) list.push(row);
    else map.set(row.clientKey, [row]);
  }

  const groups = Array.from(map.entries()).map(([key, groupRows]) => ({
    key,
    label: groupRows[0]?.clientName ?? NO_CLIENT_LABEL,
    rows: groupRows.slice().sort((a, b) => a.project.name.localeCompare(b.project.name)),
  }));

  groups.sort((a, b) => {
    if (a.key === NO_CLIENT_KEY) return 1;
    if (b.key === NO_CLIENT_KEY) return -1;
    return a.label.localeCompare(b.label);
  });

  return groups;
}
