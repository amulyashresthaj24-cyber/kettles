/**
 * Client invoice drafts from unbilled confirmed time.
 *
 * Pure. A project's billed-through date is the cutoff while the project
 * exists. Hours whose project is gone keep a cutoff on the session itself.
 * The invoices screen writes those cutoffs after the freelancer sends the draft.
 */

import { sessionInvoiceBilled, toLocalDateString } from "./billed";
import { groupBy, indexById } from "./collections";
import { formatCurrency, formatDuration } from "./format";
import { describeRate, earningsCents, resolveHourlyRate } from "./rates";
import type { Client, Project, Session } from "./types";

export const UNASSIGNED_CLIENT_ID = "unassigned";
export const UNASSIGNED_PROJECT_ID = "unassigned";
const NOTE_LIMIT = 8;

export interface InvoiceLine {
  projectId: string;
  projectName: string;
  /** False when the session points at a project that is no longer in the workspace. */
  knownProject: boolean;
  seconds: number;
  billableSeconds: number;
  nonBillableSeconds: number;
  dollarsPerHour: number;
  rateLabel: string;
  earningsCents: number;
  sessionCount: number;
  notes: string[];
  notesOmitted: number;
  earliestEndedAt: number;
  latestEndedAt: number;
  /** Local day that covers every unbilled session on this line. */
  billedThrough: string;
}

export interface InvoiceDraft {
  id: string;
  clientId: string | null;
  clientName: string;
  clientEmail?: string;
  lines: InvoiceLine[];
  totalSeconds: number;
  billableSeconds: number;
  totalEarningsCents: number;
  earliestEndedAt: number;
  latestEndedAt: number;
  missingRate: boolean;
}

export interface InvoiceLedger {
  drafts: InvoiceDraft[];
  totalEarningsCents: number;
  totalSeconds: number;
}

interface LineAcc {
  projectId: string;
  projectName: string;
  knownProject: boolean;
  seconds: number;
  billableSeconds: number;
  nonBillableSeconds: number;
  dollarsPerHour: number;
  rateLabel: string;
  earningsCents: number;
  sessionCount: number;
  notes: string[];
  seenNotes: Set<string>;
  notesOmitted: number;
  earliestEndedAt: number;
  latestEndedAt: number;
}

function isConfirmed(session: Session): boolean {
  return session.endedAt != null && session.isDraft !== true && (session.state ?? "confirmed") === "confirmed";
}

function pushNote(acc: LineAcc, text: string) {
  const trimmed = text.trim();
  if (!trimmed || acc.seenNotes.has(trimmed)) return;
  acc.seenNotes.add(trimmed);
  if (acc.notes.length >= NOTE_LIMIT) {
    acc.notesOmitted += 1;
    return;
  }
  acc.notes.push(trimmed);
}

function toLine(acc: LineAcc): InvoiceLine {
  return {
    projectId: acc.projectId,
    projectName: acc.projectName,
    knownProject: acc.knownProject,
    seconds: acc.seconds,
    billableSeconds: acc.billableSeconds,
    nonBillableSeconds: acc.nonBillableSeconds,
    dollarsPerHour: acc.dollarsPerHour,
    rateLabel: acc.rateLabel,
    earningsCents: acc.earningsCents,
    sessionCount: acc.sessionCount,
    notes: acc.notes,
    notesOmitted: acc.notesOmitted,
    earliestEndedAt: acc.earliestEndedAt,
    latestEndedAt: acc.latestEndedAt,
    billedThrough: toLocalDateString(new Date(acc.latestEndedAt)),
  };
}

function compareLines(a: InvoiceLine, b: InvoiceLine): number {
  if (b.earningsCents !== a.earningsCents) return b.earningsCents - a.earningsCents;
  return a.projectName.localeCompare(b.projectName);
}

/**
 * One draft per client, plus a single "No client" draft for projects that
 * aren't linked. Sessions with no project stay on that draft as "No project".
 * Already-billed sessions, running sessions, drafts, and zero-length rows
 * stay out.
 */
export function buildInvoiceLedger(
  sessions: readonly Session[],
  projects: readonly Project[],
  clients: readonly Client[]
): InvoiceLedger {
  const projectById = indexById(projects);
  const clientById = indexById(clients);
  const linesByClient = new Map<string, LineAcc[]>();
  const grouped = groupBy(sessions, (session) => session.projectId || UNASSIGNED_PROJECT_ID);

  for (const [projectId, projectSessions] of Array.from(grouped.entries())) {
    const project =
      projectId === UNASSIGNED_PROJECT_ID ? null : projectById.get(projectId) ?? null;
    const client = project?.clientId ? clientById.get(project.clientId) : undefined;
    const rate = resolveHourlyRate(project, client);
    let acc: LineAcc | null = null;

    const ordered = [...projectSessions].sort(
      (a, b) => (a.endedAt ?? a.startedAt) - (b.endedAt ?? b.startedAt)
    );

    for (const session of ordered) {
      if (!isConfirmed(session) || session.endedAt == null) continue;
      const seconds = Math.max(0, Math.floor(session.durationSeconds));
      if (seconds <= 0) continue;
      if (sessionInvoiceBilled(session, project?.billedThrough)) continue;

      if (!acc) {
        acc = {
          projectId,
          projectName:
            project?.name?.trim() ||
            (projectId === UNASSIGNED_PROJECT_ID ? "No project" : "Untitled project"),
          knownProject: project != null,
          seconds: 0,
          billableSeconds: 0,
          nonBillableSeconds: 0,
          dollarsPerHour: rate.dollarsPerHour,
          rateLabel: describeRate(rate),
          earningsCents: 0,
          sessionCount: 0,
          notes: [],
          seenNotes: new Set(),
          notesOmitted: 0,
          earliestEndedAt: session.endedAt,
          latestEndedAt: session.endedAt,
        };
      }

      const billable = !!session.billable;
      acc.seconds += seconds;
      acc.sessionCount += 1;
      if (billable) acc.billableSeconds += seconds;
      else acc.nonBillableSeconds += seconds;
      acc.earningsCents += earningsCents(seconds, rate.dollarsPerHour, billable);
      if (session.endedAt < acc.earliestEndedAt) acc.earliestEndedAt = session.endedAt;
      if (session.endedAt > acc.latestEndedAt) acc.latestEndedAt = session.endedAt;
      for (const note of session.notes ?? []) pushNote(acc, note.text);
    }

    if (!acc) continue;
    const clientKey = client ? client.id : UNASSIGNED_CLIENT_ID;
    const list = linesByClient.get(clientKey);
    if (list) list.push(acc);
    else linesByClient.set(clientKey, [acc]);
  }

  const drafts: InvoiceDraft[] = [];
  for (const [clientKey, accs] of Array.from(linesByClient.entries())) {
    const client = clientKey === UNASSIGNED_CLIENT_ID ? undefined : clientById.get(clientKey);
    const lines = accs.map(toLine).sort(compareLines);
    drafts.push({
      id: clientKey,
      clientId: client?.id ?? null,
      clientName: client?.name?.trim() || "No client",
      clientEmail: client?.email?.trim() || undefined,
      lines,
      totalSeconds: lines.reduce((sum, line) => sum + line.seconds, 0),
      billableSeconds: lines.reduce((sum, line) => sum + line.billableSeconds, 0),
      totalEarningsCents: lines.reduce((sum, line) => sum + line.earningsCents, 0),
      earliestEndedAt: Math.min(...lines.map((line) => line.earliestEndedAt)),
      latestEndedAt: Math.max(...lines.map((line) => line.latestEndedAt)),
      missingRate: lines.some((line) => line.billableSeconds > 0 && line.dollarsPerHour <= 0),
    });
  }

  drafts.sort((a, b) => {
    if (b.totalEarningsCents !== a.totalEarningsCents) {
      return b.totalEarningsCents - a.totalEarningsCents;
    }
    if (a.clientId == null) return 1;
    if (b.clientId == null) return -1;
    return a.clientName.localeCompare(b.clientName);
  });

  return {
    drafts,
    totalEarningsCents: drafts.reduce((sum, draft) => sum + draft.totalEarningsCents, 0),
    totalSeconds: drafts.reduce((sum, draft) => sum + draft.totalSeconds, 0),
  };
}

/**
 * Open the requested client's draft. A missing request stays unselected so
 * Copy draft and Mark billed cannot land on another client.
 */
/** Sessions that belong on this invoice line, including hours with no project. */
export function sessionMatchesInvoiceLine(
  session: Pick<Session, "projectId">,
  line: Pick<InvoiceLine, "projectId">
): boolean {
  return (session.projectId || UNASSIGNED_PROJECT_ID) === line.projectId;
}

export function selectInvoiceDraft<T extends { id: string }>(
  drafts: readonly T[],
  preferredId: string | null | undefined
): T | null {
  if (preferredId) {
    return drafts.find((draft) => draft.id === preferredId) ?? null;
  }
  return drafts[0] ?? null;
}

function formatDay(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function lineSummary(line: InvoiceLine): string {
  const money = formatCurrency(line.earningsCents);
  if (line.billableSeconds > 0 && line.nonBillableSeconds > 0) {
    return `${line.projectName}\n  ${formatDuration(line.billableSeconds)} billable · ${line.rateLabel} · ${money}\n  + ${formatDuration(line.nonBillableSeconds)} non-billable, not charged`;
  }
  if (line.billableSeconds > 0) {
    return `${line.projectName}\n  ${formatDuration(line.billableSeconds)} · ${line.rateLabel} · ${money}`;
  }
  return `${line.projectName}\n  ${formatDuration(line.nonBillableSeconds)} non-billable · ${money}`;
}

/** Plain text a freelancer can paste into email. Not a tax invoice. */
export function formatInvoiceText(
  draft: InvoiceDraft,
  options?: { fromName?: string; preparedOn?: Date }
): string {
  const prepared = formatDay((options?.preparedOn ?? new Date()).getTime());
  const from = options?.fromName?.trim();
  const period =
    draft.earliestEndedAt === draft.latestEndedAt
      ? formatDay(draft.earliestEndedAt)
      : `${formatDay(draft.earliestEndedAt)} – ${formatDay(draft.latestEndedAt)}`;

  const lines = [
    "INVOICE DRAFT",
    from ? `From: ${from}` : null,
    `To: ${draft.clientName}`,
    draft.clientEmail ? `Email: ${draft.clientEmail}` : null,
    `Prepared: ${prepared}`,
    `Period: ${period}`,
    "",
    ...draft.lines.flatMap((line) => {
      const block = [lineSummary(line)];
      for (const note of line.notes) block.push(`  - ${note}`);
      if (line.notesOmitted > 0) {
        block.push(`  - + ${line.notesOmitted} more note${line.notesOmitted === 1 ? "" : "s"} in Kettles`);
      }
      block.push("");
      return block;
    }),
    `Total time  ${formatDuration(draft.totalSeconds)}`,
    `Amount due  ${formatCurrency(draft.totalEarningsCents)}`,
    "",
    "Unbilled time from Kettles. This is a draft, not a tax invoice.",
  ];

  return lines.filter((line) => line !== null).join("\n");
}

/** One line for the dashboard card. */
export function describeInvoiceLedger(ledger: InvoiceLedger): string {
  if (ledger.drafts.length === 0 || ledger.totalSeconds <= 0) {
    return "Nothing is waiting to invoice.";
  }
  const named = ledger.drafts.filter((draft) => draft.clientId).length;
  const loose = ledger.drafts.some((draft) => draft.clientId == null);
  const who =
    named === 0
      ? "Projects without a client"
      : `${named} client${named === 1 ? "" : "s"}${loose ? ", plus work with no client" : ""}`;
  const missing = ledger.drafts.filter((draft) => draft.missingRate).length;
  const rateNote =
    missing > 0
      ? ` ${missing} ${missing === 1 ? "draft has" : "drafts have"} time with no rate.`
      : "";
  return `${who} · ${formatDuration(ledger.totalSeconds)} unbilled.${rateNote}`;
}

/** mailto bodies die quietly past a couple of thousand characters. */
export const INVOICE_MAIL_LIMIT = 1800;

export function invoiceMailto(draft: InvoiceDraft, text: string): string | null {
  if (!draft.clientEmail || text.length > INVOICE_MAIL_LIMIT) return null;
  const subject = `Invoice draft — ${draft.clientName}`;
  return `mailto:${draft.clientEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}
