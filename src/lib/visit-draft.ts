/**
 * The landing page's own session.
 *
 * A visitor can start a timer on the page, and the last section prints what it
 * came to. The text is built by the same ledger the app uses, so the demo cannot
 * drift from the product. Pure: nothing here is stored or sent.
 */

import { buildInvoiceLedger, formatInvoiceText } from "./invoice";
import type { Client, Project, Session } from "./types";

export type VisitStatus = "idle" | "running" | "paused" | "logged";

export interface Visit {
  status: VisitStatus;
  task: string;
  rate: number;
  /** First start, for the draft's period line. */
  startedAt: number | null;
  /** Start of the current running stretch. */
  resumedAt: number | null;
  /** Seconds from finished stretches. */
  bankedSeconds: number;
  notes: readonly string[];
}

export type VisitAction =
  | { type: "start"; at: number }
  | { type: "pause"; at: number }
  | { type: "stop"; at: number }
  | { type: "task"; task: string }
  | { type: "rate"; rate: number }
  | { type: "note"; text: string };

export function visitSeconds(visit: Visit, now: number): number {
  const live = visit.resumedAt == null ? 0 : Math.max(0, (now - visit.resumedAt) / 1000);
  return Math.floor(visit.bankedSeconds + live);
}

export function visitReducer(visit: Visit, action: VisitAction): Visit {
  switch (action.type) {
    case "start":
      if (visit.status === "running") return visit;
      return {
        ...visit,
        status: "running",
        startedAt: visit.startedAt ?? action.at,
        resumedAt: action.at,
      };
    case "pause":
    case "stop":
      if (visit.status === "idle") return visit;
      return {
        ...visit,
        status: action.type === "stop" ? "logged" : "paused",
        bankedSeconds: visitSeconds(visit, action.at),
        resumedAt: null,
      };
    case "task":
      return { ...visit, task: action.task };
    case "rate":
      return { ...visit, rate: action.rate };
    case "note":
      // Notes describe a session. With no session there is nothing to describe.
      if (visit.status === "idle" || visit.notes.includes(action.text)) return visit;
      return { ...visit, notes: [...visit.notes, action.text] };
  }
}

/** The app's invoice draft for this visit, or null when no time was kept. */
export function visitDraftText(visit: Visit, now: number): string | null {
  const seconds = visitSeconds(visit, now);
  if (visit.startedAt == null || seconds <= 0) return null;

  const client: Client = { id: "visitor", name: "Whoever pays you", hourlyRate: visit.rate };
  const project: Project = {
    id: "page",
    name: "Reading the Kettles website",
    clientId: client.id,
    color: "blue",
    billable: true,
    hourlyRate: visit.rate,
  };
  const session: Session = {
    id: "visit",
    taskId: "visit",
    projectId: project.id,
    billable: true,
    startedAt: visit.startedAt,
    endedAt: now,
    durationSeconds: seconds,
    paused: false,
    state: "confirmed",
    notes: [visit.task, ...visit.notes].map((text, i) => ({ id: String(i), timestamp: now, text })),
  };
  const [draft] = buildInvoiceLedger([session], [project], [client]).drafts;
  return draft ? formatInvoiceText(draft, { preparedOn: new Date(now) }) : null;
}
