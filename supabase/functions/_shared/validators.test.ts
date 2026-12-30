import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  budgetDollars,
  canonicalLogoPath,
  formatEntityResponse,
  formatSessionWriteResponse,
  mergeEntityData,
  normalizeBilledThrough,
  normalizeLogoPath,
  normalizeMoneyFields,
  isMissingRow,
  publicErrorMessage,
  rateDollars,
  readJsonBody,
  sanitizeData,
  validateRequired,
  validateUUID,
} from "./validators";

const USER = "11111111-2222-4333-8444-555555555555";
const FILE = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

describe("validateUUID", () => {
  it("accepts a v4 uuid in either case", () => {
    expect(validateUUID(USER)).toBe(true);
    expect(validateUUID(USER.toUpperCase())).toBe(true);
  });

  it("rejects local ids, junk and injection attempts", () => {
    expect(validateUUID("k3j4h5g6f7d8s9a0")).toBe(false);
    expect(validateUUID("")).toBe(false);
    expect(validateUUID(`${USER}' or 1=1 --`)).toBe(false);
  });
});

describe("validateRequired", () => {
  it("names the first missing or blank field", () => {
    expect(validateRequired({ name: "  " }, ["name"])).toBe("Missing required field: name");
    expect(validateRequired({ name: "Acme" }, ["name", "title"])).toBe("Missing required field: title");
    expect(validateRequired({ name: "Acme" }, ["name"])).toBeNull();
  });
});

describe("sanitizeData", () => {
  it("strips ids, ownership and foreign-key fields", () => {
    const clean = sanitizeData({
      id: "x",
      user_id: "u",
      userId: "u",
      projectId: "p",
      task_id: "t",
      createdAt: 1,
      unacked: true,
      deletedNoteIds: ["n2"],
      title: "Keep me",
    });
    expect(clean).toEqual({ title: "Keep me" });
  });

  it("drops prototype-pollution keys and absurdly long keys", () => {
    const payload = JSON.parse('{"__proto__": {"polluted": true}, "constructor": 1, "ok": 2}');
    const clean = sanitizeData({ ...payload, ["k".repeat(65)]: 1 });
    expect(clean).toEqual({ ok: 2 });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it("copes with a missing body", () => {
    expect(sanitizeData(undefined as never)).toEqual({});
  });
});

describe("canonicalLogoPath / normalizeLogoPath", () => {
  it("accepts only the caller's own folder, lower-cased", () => {
    expect(canonicalLogoPath(`${USER.toUpperCase()}/${FILE}.WEBP`, USER)).toBe(`${USER}/${FILE}.webp`);
    expect(canonicalLogoPath(`${FILE}/${FILE}.webp`, USER)).toBeNull();
    expect(canonicalLogoPath(`../${USER}/${FILE}.webp`, USER)).toBeNull();
    expect(canonicalLogoPath(`${USER}/${FILE}.svg`, USER)).toBeNull();
  });

  it("clears on empty, errors on someone else's path, ignores an absent field", () => {
    expect(normalizeLogoPath({ logoPath: "" }, USER).data.logoPath).toBeNull();
    expect(normalizeLogoPath({ logoPath: `${FILE}/${FILE}.png` }, USER).error).toBe("Invalid logoPath");
    expect(normalizeLogoPath({ name: "x" }, USER)).toEqual({ data: { name: "x" } });
  });
});

describe("isMissingRow", () => {
  it("recognises PostgREST's empty single-row result", () => {
    expect(isMissingRow({ code: "PGRST116" })).toBe(true);
    expect(isMissingRow({ code: "23505" })).toBe(false);
    expect(isMissingRow(null)).toBe(false);
  });
});

describe("publicErrorMessage", () => {
  beforeEach(() => vi.spyOn(console, "error").mockImplementation(() => undefined));
  afterEach(() => vi.restoreAllMocks());

  it("passes through messages written for the client", () => {
    expect(publicErrorMessage(new Error("Invalid task ID"))).toBe("Invalid task ID");
    expect(publicErrorMessage("Missing required field: name")).toBe("Missing required field: name");
    expect(publicErrorMessage({ message: "project does not belong to user" })).toBe(
      "project does not belong to user"
    );
  });

  it("hides database and stack messages", () => {
    expect(publicErrorMessage(new Error('duplicate key value violates unique constraint "x"'))).toBe(
      "Request failed"
    );
    expect(publicErrorMessage(null, "Nope")).toBe("Nope");
  });
});

describe("readJsonBody", () => {
  const req = (body: string) => new Request("https://x.test", { method: "POST", body });

  it("parses JSON and treats an empty body as {}", async () => {
    expect(await readJsonBody(req('{"a":1}'))).toEqual({ body: { a: 1 } });
    expect(await readJsonBody(req("   "))).toEqual({ body: {} });
  });

  it("rejects bad JSON and oversized bodies", async () => {
    expect(await readJsonBody(req("{nope"))).toEqual({ error: "Invalid JSON" });
    expect(await readJsonBody(req("x".repeat(20)), 10)).toEqual({ error: "Request too large" });
  });
});

describe("normalizeMoneyFields", () => {
  it("coerces strings, rounds to cents and treats 0 / empty as cleared", () => {
    expect(normalizeMoneyFields({ hourlyRate: "85.555", budget: 0 }).data).toEqual({
      hourlyRate: 85.56,
      budget: null,
    });
    expect(normalizeMoneyFields({ budget: "" }).data.budget).toBeNull();
  });

  it("rejects negatives, non-numbers and absurd rates", () => {
    expect(normalizeMoneyFields({ budget: -1 }).error).toBe("budget must not be negative");
    expect(normalizeMoneyFields({ hourlyRate: "abc" }).error).toBe("hourlyRate must be a number");
    expect(normalizeMoneyFields({ hourlyRate: 100_001 }).error).toMatch(/at most/);
  });

  it("leaves absent fields absent", () => {
    expect(normalizeMoneyFields({ name: "x" }).data).toEqual({ name: "x" });
  });
});

describe("mergeEntityData", () => {
  it("overlays the patch and removes keys patched to null", () => {
    expect(mergeEntityData({ a: 1, b: 2 }, { b: null, c: 3 })).toEqual({ a: 1, c: 3 });
    expect(mergeEntityData(null, { a: 1 })).toEqual({ a: 1 });
  });
});

describe("rateDollars / budgetDollars", () => {
  it("reads dollars from JSONB or columns and converts cents", () => {
    expect(rateDollars({ data: { hourlyRate: 90 } })).toBe(90);
    expect(rateDollars({ hourly_rate: 75 })).toBe(75);
    expect(rateDollars({ hourly_rate_cents: 12_550 })).toBe(125.5);
    expect(budgetDollars({ budget_cents: 100_000 })).toBe(1000);
  });

  it("treats zero and junk as no rate", () => {
    expect(rateDollars({ data: { hourlyRate: 0 } })).toBeUndefined();
    expect(budgetDollars({ budget: "lots" })).toBeUndefined();
    expect(rateDollars(null)).toBeUndefined();
  });
});

describe("formatEntityResponse", () => {
  it("returns null for no row", () => {
    expect(formatEntityResponse(null)).toBeNull();
  });

  it("flattens JSONB data and converts timestamps to milliseconds", () => {
    const row = formatEntityResponse({
      id: FILE,
      created_at: "2026-01-01T00:00:00.000Z",
      updated_at: "2026-01-02T00:00:00.000Z",
      data: { title: "From JSONB", urgency: "high" },
      project_id: null,
    });
    expect(row.id).toBe(FILE);
    expect(row.title).toBe("From JSONB");
    expect(row.urgency).toBe("high");
    expect(row.createdAt).toBe(Date.UTC(2026, 0, 1));
    expect(row.updatedAt).toBe(Date.UTC(2026, 0, 2));
  });

  it("keeps a legacy date-only due day instead of shifting it through Date", () => {
    const row = formatEntityResponse({
      id: FILE,
      data: { dateRange: { dueDate: "2026-09-15" } },
    });
    expect(row.dateRange).toBe("2026-09-15");
  });

  it("keeps a legacy epoch due date as an instant for the client to localize", () => {
    const due = Date.UTC(2026, 8, 15, 20, 30);
    const row = formatEntityResponse({
      id: FILE,
      data: { dateRange: { dueDate: due } },
    });
    expect(row.dateRange).toBe(new Date(due).toISOString());
  });

  it("clears a JSONB project or task id when the column was unlinked", () => {
    const session = formatEntityResponse({
      id: FILE,
      started_at: "2026-01-01T10:00:00.000Z",
      ended_at: "2026-01-01T11:00:00.000Z",
      duration_seconds: 3600,
      project_id: null,
      task_id: null,
      data: { projectId: "gone-project", taskId: "gone-task", state: "confirmed" },
    });
    expect(session.projectId).toBeNull();
    expect(session.taskId).toBeNull();
  });

  it("prefers a JSONB duration the column did not store", () => {
    const row = formatEntityResponse({
      id: FILE,
      started_at: "2026-01-01T10:00:00.000Z",
      ended_at: "2026-01-01T12:00:00.000Z",
      duration_seconds: 1800,
      data: { durationSeconds: 7200, state: "confirmed" },
    });
    expect(row.durationSeconds).toBe(7200);
  });

  it("keeps the repaired duration on a create or update response", () => {
    const row = formatSessionWriteResponse({
      id: FILE,
      started_at: "2026-01-01T10:00:00.000Z",
      ended_at: "2026-01-01T12:00:00.000Z",
      duration_seconds: 1800,
      billable: true,
      task_id: null,
      project_id: null,
      data: { durationSeconds: 7200, state: "confirmed" },
    });
    expect(row.durationSeconds).toBe(7200);
    expect(row.billable).toBe(true);
    expect(row.taskId).toBeNull();
  });

  it("keeps a column duration when JSONB still says zero", () => {
    const row = formatEntityResponse({
      id: FILE,
      started_at: "2026-01-01T10:00:00.000Z",
      ended_at: "2026-01-01T11:00:00.000Z",
      duration_seconds: 3600,
      data: { durationSeconds: 0, state: "confirmed" },
    });
    expect(row.durationSeconds).toBe(3600);
  });

  it("repairs session bounds when the column and JSONB disagree", () => {
    const started = Date.UTC(2026, 0, 1, 10);
    const ended = started + 2 * 60 * 60 * 1000;
    const row = formatEntityResponse({
      id: FILE,
      started_at: new Date(started).toISOString(),
      ended_at: new Date(started + 30 * 60 * 1000).toISOString(),
      duration_seconds: 7200,
      data: { startedAt: started, endedAt: ended, durationSeconds: 7200 },
    });
    expect(row.startedAt).toBe(started);
    expect(row.endedAt).toBe(ended);
  });
});

describe("normalizeBilledThrough", () => {
  it("accepts a real calendar day and clears blanks", () => {
    expect(normalizeBilledThrough({ billedThrough: "2026-09-10" })).toEqual({
      data: { billedThrough: "2026-09-10" },
    });
    expect(normalizeBilledThrough({ billedThrough: "" })).toEqual({
      data: { billedThrough: null },
    });
  });

  it("rejects garbage and impossible dates", () => {
    expect(normalizeBilledThrough({ billedThrough: "zzzz-invalid" }).error).toBe("Invalid billedThrough");
    expect(normalizeBilledThrough({ billedThrough: "2026-02-31" }).error).toBe("Invalid billedThrough");
  });
});
