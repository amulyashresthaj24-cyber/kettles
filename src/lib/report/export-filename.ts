import type { DateRange } from "@/lib/report-dates";
import { formatRangeForFilename } from "@/lib/report-dates";
import { FILE_PREFIX } from "./constants";
import type { ReportFilters } from "./data";

function slug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^0-9a-z]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

/** Keep two exports from the same period from sharing one download name. */
export function reportExportFilename(
  scope: string,
  range: DateRange,
  filters: Pick<ReportFilters, "projectId" | "clientId" | "tag" | "billable" | "billed">,
  names: { project?: string | null; client?: string | null },
  extension: "pdf" | "xlsx"
): string {
  const parts = [FILE_PREFIX, scope, formatRangeForFilename(range)];
  const client = names.client ? slug(names.client) : "";
  const project = names.project ? slug(names.project) : "";
  const tag = filters.tag ? slug(filters.tag) : "";
  if (client) parts.push(client);
  if (project) parts.push(project);
  if (tag) parts.push(tag);
  if (filters.billable && filters.billable !== "all") parts.push(filters.billable);
  if (filters.billed && filters.billed !== "all") parts.push(filters.billed);
  return `${parts.join("-")}.${extension}`;
}
