import { describe, expect, it } from "vitest";
import { indexById, groupBy } from "./collections";
import {
  buildInvoiceLedger,
  describeInvoiceLedger,
  formatInvoiceText,
  invoiceMailto,
  selectInvoiceDraft,
} from "./invoice";
import type { Client, Project, Session } from "./types";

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
    email: "billing@acme.test",
    ...partial,
  };
}

function session(partial: Partial<Session>): Session {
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

describe("collections", () => {
  it("indexes by id and groups without dropping rows", () => {
    const rows = [{ id: "a" }, { id: "b" }];
    expect(indexById(rows).get("b")).toEqual({ id: "b" });
    const grouped = groupBy(
      [{ id: "1", bucket: "x" }, { id: "2", bucket: "x" }, { id: "3", bucket: "y" }],
      (row) => row.bucket
    );
    expect(grouped.get("x")).toHaveLength(2);
    expect(grouped.get("y")).toHaveLength(1);
  });
});

describe("buildInvoiceLedger", () => {
  it("bills a client from unbilled time and prefers the project rate", () => {
    const ledger = buildInvoiceLedger(
      [session({})],
      [project()],
      [client()]
    );
    expect(ledger.drafts).toHaveLength(1);
    expect(ledger.drafts[0].clientName).toBe("Acme");
    expect(ledger.drafts[0].lines[0].dollarsPerHour).toBe(100);
    expect(ledger.drafts[0].lines[0].rateLabel).toBe("$100/hr");
    expect(ledger.totalEarningsCents).toBe(20000);
    expect(ledger.drafts[0].lines[0].billedThrough).toBe("2026-09-01");
  });

  it("drops time already inside the billed-through day", () => {
    const ledger = buildInvoiceLedger(
      [
        session({ id: "billed", endedAt: atLocal(2026, 9, 1, 11) }),
        session({
          id: "open",
          endedAt: atLocal(2026, 9, 3, 15),
          startedAt: atLocal(2026, 9, 3, 14),
          durationSeconds: HOUR,
        }),
      ],
      [project({ billedThrough: "2026-09-01" })],
      [client()]
    );
    expect(ledger.drafts[0].lines[0].sessionCount).toBe(1);
    expect(ledger.totalEarningsCents).toBe(10000);
    expect(ledger.drafts[0].lines[0].billedThrough).toBe("2026-09-03");
  });

  it("ignores running, draft, and zero-length sessions", () => {
    const ledger = buildInvoiceLedger(
      [
        session({ id: "run", state: "running", endedAt: undefined, durationSeconds: HOUR }),
        session({ id: "draft", state: "draft" }),
        session({ id: "empty", durationSeconds: 0 }),
      ],
      [project()],
      [client()]
    );
    expect(ledger.drafts).toHaveLength(0);
  });

  it("keeps unlinked projects in one No client draft and flags a missing rate", () => {
    const ledger = buildInvoiceLedger(
      [
        session({ id: "a", projectId: "p1" }),
        session({ id: "b", projectId: "p2", durationSeconds: HOUR }),
      ],
      [project({ clientId: null, hourlyRate: null }), project({ id: "p2", name: "Internals", clientId: undefined, hourlyRate: null })],
      [client()]
    );
    expect(ledger.drafts).toHaveLength(1);
    expect(ledger.drafts[0].clientId).toBeNull();
    expect(ledger.drafts[0].clientName).toBe("No client");
    expect(ledger.drafts[0].missingRate).toBe(true);
    expect(ledger.totalEarningsCents).toBe(0);
    expect(ledger.drafts[0].lines.map((line) => line.projectName).sort()).toEqual([
      "Internals",
      "Website",
    ]);
  });

  it("splits two clients and sorts the larger bill first", () => {
    const ledger = buildInvoiceLedger(
      [
        session({ id: "a", projectId: "p1", durationSeconds: HOUR }),
        session({ id: "b", projectId: "p2", durationSeconds: 3 * HOUR }),
      ],
      [
        project({ id: "p1", clientId: "c1", hourlyRate: 100 }),
        project({ id: "p2", name: "Brand", clientId: "c2", hourlyRate: 80 }),
      ],
      [client(), client({ id: "c2", name: "Harbor", email: "ap@harbor.test", hourlyRate: 10 })]
    );
    expect(ledger.drafts.map((draft) => draft.clientName)).toEqual(["Harbor", "Acme"]);
    expect(ledger.drafts[0].totalEarningsCents).toBe(24000);
  });

  it("dedupes notes, caps them, and still shows a deleted project", () => {
    const notes = Array.from({ length: 10 }, (_, i) => ({
      id: `n${i}`,
      timestamp: i,
      text: i === 3 ? "Homepage" : `Note ${i}`,
    }));
    notes.push({ id: "dup", timestamp: 99, text: "Homepage" });
    const ledger = buildInvoiceLedger(
      [session({ notes }), session({ id: "gone", projectId: "missing", durationSeconds: HOUR })],
      [project()],
      [client()]
    );
    const lines = ledger.drafts.flatMap((draft) => draft.lines);
    const website = lines.find((line) => line.projectId === "p1");
    const missing = lines.find((line) => line.projectId === "missing");
    expect(website?.notes).toHaveLength(8);
    expect(website?.notes.filter((note) => note === "Homepage")).toHaveLength(1);
    expect(website?.notesOmitted).toBe(2);
    expect(missing?.knownProject).toBe(false);
    expect(missing?.projectName).toBe("Untitled project");
  });

  it("leaves already billed hours off the ledger after the project is gone", () => {
    const ledger = buildInvoiceLedger(
      [
        session({
          id: "closed",
          projectId: "",
          endedAt: atLocal(2026, 9, 10, 11),
          billedThrough: "2026-09-15",
        }),
        session({
          id: "open",
          projectId: "",
          endedAt: atLocal(2026, 9, 16, 11),
          durationSeconds: HOUR,
        }),
      ],
      [],
      [client()]
    );
    const line = ledger.drafts.flatMap((draft) => draft.lines)[0];
    expect(line.sessionCount).toBe(1);
    expect(line.seconds).toBe(HOUR);
  });

  it("keeps confirmed hours that have no project on the ledger", () => {
    const ledger = buildInvoiceLedger(
      [session({ id: "loose", projectId: undefined, durationSeconds: HOUR })],
      [project()],
      [client()]
    );
    const line = ledger.drafts.flatMap((draft) => draft.lines)[0];
    expect(ledger.drafts[0].clientName).toBe("No client");
    expect(line.projectName).toBe("No project");
    expect(line.knownProject).toBe(false);
    expect(line.seconds).toBe(HOUR);
  });

  it("writes a pasteable draft and refuses a mailto that would be truncated", () => {
    const ledger = buildInvoiceLedger([session({})], [project()], [client()]);
    const draft = ledger.drafts[0];
    const text = formatInvoiceText(draft, {
      fromName: "Ada",
      preparedOn: new Date(2026, 11, 15),
    });
    expect(text).toContain("From: Ada");
    expect(text).toContain("To: Acme");
    expect(text).toContain("Website");
    expect(text).toContain("$200.00");
    expect(text).toContain("not a tax invoice");
    expect(invoiceMailto(draft, text)).toContain("mailto:billing@acme.test");
    expect(invoiceMailto(draft, "x".repeat(2000))).toBeNull();
    expect(describeInvoiceLedger(ledger)).toContain("1 client");
  });

  it("separates non-billable time from the amount due", () => {
    const ledger = buildInvoiceLedger(
      [
        session({ id: "paid", durationSeconds: HOUR }),
        session({ id: "free", billable: false, durationSeconds: 30 * 60 }),
      ],
      [project()],
      [client()]
    );
    const text = formatInvoiceText(ledger.drafts[0]);
    expect(ledger.totalEarningsCents).toBe(10000);
    expect(text).toContain("non-billable, not charged");
    expect(text).toContain("$100.00");
  });
});

describe("selectInvoiceDraft", () => {
  const drafts = [{ id: "c2" }, { id: "c1" }];

  it("opens the first draft when no client is requested", () => {
    expect(selectInvoiceDraft(drafts, null)?.id).toBe("c2");
    expect(selectInvoiceDraft(drafts, undefined)?.id).toBe("c2");
  });

  it("opens the requested client when that draft exists", () => {
    expect(selectInvoiceDraft(drafts, "c1")?.id).toBe("c1");
  });

  it("does not fall back to another client when the requested draft is missing", () => {
    expect(selectInvoiceDraft(drafts, "c-missing")).toBeNull();
  });

  it("returns null when there are no drafts", () => {
    expect(selectInvoiceDraft([], null)).toBeNull();
    expect(selectInvoiceDraft([], "c1")).toBeNull();
  });
});
