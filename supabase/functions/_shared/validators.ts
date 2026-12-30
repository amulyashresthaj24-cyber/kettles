export function validateUUID(id: string): boolean {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  return uuidRegex.test(id);
}

export function validateRequired(data: Record<string, any>, fields: string[]): string | null {
  for (const field of fields) {
    if (!data[field] || (typeof data[field] === 'string' && !data[field].trim())) {
      return `Missing required field: ${field}`;
    }
  }
  return null;
}

/** Max JSON body size for authenticated CRUD edge functions (bytes). */
export const MAX_JSON_BODY_BYTES = 65_536;

/** Private bucket for project logos. Keep in sync with src/lib/project-logo.ts. */
export const PROJECT_LOGO_BUCKET = 'project-logos';

const LOGO_PATH =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\/([0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\.(webp|png)$/i;

/** Normalize a client logoPath or return null when it is not owned by userId. */
export function canonicalLogoPath(value: unknown, userId: string): string | null {
  if (typeof value !== 'string') return null;
  const match = LOGO_PATH.exec(value);
  if (!match) return null;
  if (match[1].toLowerCase() !== userId.toLowerCase()) return null;
  return `${match[1].toLowerCase()}/${match[2].toLowerCase()}.${match[3].toLowerCase()}`;
}

/**
 * Accept `logoPath` only as a storage path under the caller's folder.
 * `null` / "" clears the key via mergeEntityData.
 */
export function normalizeLogoPath(
  data: Record<string, any>,
  userId: string
): { data: Record<string, any>; error?: string } {
  if (!Object.prototype.hasOwnProperty.call(data, 'logoPath')) return { data };
  const value = data.logoPath;
  if (value === null || value === undefined || value === '') {
    return { data: { ...data, logoPath: null } };
  }
  const normalized = canonicalLogoPath(value, userId);
  if (!normalized) return { data, error: 'Invalid logoPath' };
  return { data: { ...data, logoPath: normalized } };
}

const BILLED_THROUGH_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Valid `YYYY-MM-DD`, empty/null to clear, or an error for garbage. */
export function normalizeBilledThrough(
  data: Record<string, any>
): { data: Record<string, any>; error?: string } {
  if (!Object.prototype.hasOwnProperty.call(data, 'billedThrough')) return { data };
  const value = data.billedThrough;
  if (value === null || value === undefined || value === '') {
    return { data: { ...data, billedThrough: null } };
  }
  if (typeof value !== 'string') return { data, error: 'Invalid billedThrough' };
  const trimmed = value.trim();
  const match = BILLED_THROUGH_RE.exec(trimmed);
  if (!match) return { data, error: 'Invalid billedThrough' };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return { data, error: 'Invalid billedThrough' };
  }
  return { data: { ...data, billedThrough: trimmed } };
}

/** Strip internal / FK columns and dangerous prototype keys from client JSONB payloads. */
export function sanitizeData(data: Record<string, any>): Record<string, any> {
  const {
    id,
    created_at,
    updated_at,
    user_id,
    client_id,
    project_id,
    task_id,
    createdAt,
    updatedAt,
    userId,
    clientId,
    projectId,
    taskId,
    unacked,
    deletedNoteIds,
    ...rest
  } = data || {};

  const clean: Record<string, any> = {};
  for (const [key, value] of Object.entries(rest)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (key.length > 64) continue;
    clean[key] = value;
  }
  return clean;
}

/** PostgREST `.single()` uses this when no row matches. */
export function isMissingRow(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as { code?: string }).code === 'PGRST116';
}

/** Never return raw DB / stack messages to clients. */
export function publicErrorMessage(error: unknown, fallback = 'Request failed'): string {
  if (!error) return fallback;
  const message =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : typeof (error as { message?: unknown })?.message === 'string'
          ? String((error as { message: string }).message)
          : '';

  // Safe, intentional validation messages we control
  if (
    /^(Missing required field|Invalid |project_id|client_id|task_id|name is required|hourlyRate|budget)/i.test(
      message
    )
  ) {
    return message;
  }

  // Ownership / FK messages from DB triggers
  if (/does not belong to user/i.test(message)) {
    return message;
  }

  console.error('[edge]', message || error);
  return fallback;
}

/**
 * Ensure a foreign key row exists and is owned by userId.
 * Returns an error string if invalid, otherwise null.
 */
export async function assertOwnedRow(
  supabase: { from: (table: string) => any },
  table: 'projects' | 'clients' | 'tasks',
  id: string | null | undefined,
  userId: string,
  label: string
): Promise<string | null> {
  if (!id) return null;
  if (!validateUUID(id)) return `Invalid ${label}`;
  const { data, error } = await supabase
    .from(table)
    .select('id')
    .eq('id', id)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) {
    console.error(`[assertOwnedRow] ${table}`, error.message);
    return `Could not verify ${label}`;
  }
  if (!data) return `${label} not found or not owned by you`;
  return null;
}

/** Reject oversized request bodies early. */
export async function readJsonBody(
  req: Request,
  maxBytes = MAX_JSON_BODY_BYTES
): Promise<{ body?: any; error?: string }> {
  const text = await req.text();
  if (text.length > maxBytes) {
    return { error: 'Request too large' };
  }
  if (!text.trim()) return { body: {} };
  try {
    return { body: JSON.parse(text) };
  } catch {
    return { error: 'Invalid JSON' };
  }
}

/** Money-ish fields the client may send as strings, and may clear with null. */
const MONEY_FIELDS = ['hourlyRate', 'budget'] as const;

export const MAX_HOURLY_RATE = 100_000;

/**
 * Coerce money fields to positive numbers, map 0 / "" / null to null (cleared),
 * and reject values that can't be money. Returns an error message on bad input.
 */
export function normalizeMoneyFields(
  data: Record<string, any>
): { data: Record<string, any>; error?: string } {
  const out = { ...data };
  for (const field of MONEY_FIELDS) {
    if (!(field in out)) continue;
    const raw = out[field];
    if (raw === null || raw === undefined || raw === '') {
      out[field] = null;
      continue;
    }
    const num = typeof raw === 'string' ? Number(raw) : raw;
    if (typeof num !== 'number' || !Number.isFinite(num)) {
      return { data: out, error: `${field} must be a number` };
    }
    if (num < 0) return { data: out, error: `${field} must not be negative` };
    if (field === 'hourlyRate' && num > MAX_HOURLY_RATE) {
      return { data: out, error: `hourlyRate must be at most ${MAX_HOURLY_RATE}` };
    }
    out[field] = num === 0 ? null : Math.round(num * 100) / 100;
  }
  return { data: out };
}

/** Drop keys explicitly set to null so a cleared field leaves the JSONB blob. */
export function mergeEntityData(
  current: Record<string, any> | null | undefined,
  patch: Record<string, any>
): Record<string, any> {
  const merged: Record<string, any> = { ...(current || {}) };
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) delete merged[key];
    else merged[key] = value;
  }
  return merged;
}

/**
 * Hourly rate in dollars. JSONB `hourlyRate` and a `hourly_rate` column are
 * already dollars; `hourly_rate_cents` must be divided by 100.
 */
export function rateDollars(row: any): number | undefined {
  const rowData = getData(row);
  const raw = firstDefined(rowData.hourlyRate, row?.hourlyRate, row?.hourly_rate);
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  const cents = row?.hourly_rate_cents;
  if (typeof cents === 'number' && Number.isFinite(cents) && cents > 0) return cents / 100;
  return undefined;
}

/** Budget in dollars, from JSONB, a dollar column, or a cents column. */
export function budgetDollars(row: any): number | undefined {
  const rowData = getData(row);
  const raw = firstDefined(rowData.budget, row?.budget);
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  const cents = row?.budget_cents;
  if (typeof cents === 'number' && Number.isFinite(cents) && cents > 0) return cents / 100;
  return undefined;
}

function timestampToMillis(value: any): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (typeof value === 'number') return value;

  const parsed = new Date(value).getTime();
  return Number.isNaN(parsed) ? undefined : parsed;
}

function firstDefined(...values: any[]) {
  return values.find((value) => value !== undefined && value !== null);
}

function addIfDefined(target: Record<string, any>, key: string, value: any) {
  if (value !== undefined && value !== null) {
    target[key] = value;
  }
}

/**
 * When a session column and its JSONB twin disagree (legacy edge PUT wrote
 * only JSONB), pick the bound that best matches durationSeconds.
 */
function pickConsistentBound(
  columnMs: number | undefined,
  dataMs: number | undefined,
  otherMs: number | undefined,
  durationSeconds: any,
  side: 'start' | 'end'
): number | undefined {
  const col = typeof columnMs === 'number' && Number.isFinite(columnMs) ? columnMs : undefined;
  const data = typeof dataMs === 'number' && Number.isFinite(dataMs) ? dataMs : undefined;
  if (col === undefined) return data;
  if (data === undefined) return col;
  if (Math.abs(col - data) <= 60_000) return col;

  const dur = typeof durationSeconds === 'number' ? durationSeconds : Number(durationSeconds);
  const other = typeof otherMs === 'number' && Number.isFinite(otherMs) ? otherMs : undefined;
  if (!other || !Number.isFinite(dur) || dur <= 0) {
    // Prefer the JSONB value — that's what modern clients write on edit.
    return data;
  }

  const expectedOther = (ms: number) =>
    side === 'start' ? ms + dur * 1000 : ms - dur * 1000;
  const colErr = Math.abs(other - expectedOther(col));
  const dataErr = Math.abs(other - expectedOther(data));
  return dataErr < colErr ? data : col;
}

function getData(row: any): Record<string, any> {
  if (!row?.data) return {};
  if (typeof row.data === 'object' && !Array.isArray(row.data)) return row.data;
  return {};
}

function getEntityKind(row: any): 'client' | 'project' | 'task' | 'session' | 'unknown' {
  if (row.started_at !== undefined || row.duration_seconds !== undefined || row.task_id !== undefined) {
    return 'session';
  }
  if (row.project_id !== undefined) {
    return 'task';
  }
  if (row.client_id !== undefined) {
    return 'project';
  }
  if (row.email !== undefined || row.hourly_rate !== undefined || row.hourly_rate_cents !== undefined) {
    return 'client';
  }
  return 'unknown';
}

function fallbackLabel(prefix: string, id: string | undefined) {
  const suffix = id ? id.slice(0, 8) : 'new-data';
  return `${prefix} ${suffix}`;
}

/**
 * Create and update responses used to overwrite the repaired duration with the
 * column. Confirm, stop, and duration edits replace the on-screen session with
 * that response, so a stale column put the old hours back until the next list.
 */
export function formatSessionWriteResponse(row: any): any {
  const response = formatEntityResponse(row);
  if (!response) return response;
  response.taskId = row.task_id ?? null;
  response.projectId = row.project_id ?? null;
  if (row.billable !== undefined) response.billable = row.billable;
  // Keep JSONB-repaired bounds when the column is empty or disagrees.
  if (response.startedAt == null && row.started_at) {
    response.startedAt = new Date(row.started_at).getTime();
  }
  if (response.endedAt == null && row.ended_at) {
    response.endedAt = new Date(row.ended_at).getTime();
  }
  return response;
}

export function formatEntityResponse(row: any): any {
  if (!row) return null;
  const rowData = getData(row);
  const entityKind = getEntityKind(row);
  const result = {
    id: row.id,
    ...rowData,
    createdAt: timestampToMillis(firstDefined(row.created_at, rowData.createdAt)),
    updatedAt: timestampToMillis(firstDefined(row.updated_at, rowData.updatedAt)),
  };

  // Support both JSONB-backed rows and normalized column-backed rows. Some
  // deployed data uses real columns, so display fields must not depend on
  // row.data being populated.
  addIfDefined(result, 'name', firstDefined(row.name, rowData.name));
  addIfDefined(result, 'title', firstDefined(row.title, rowData.title));
  addIfDefined(result, 'description', firstDefined(row.description, rowData.description));
  addIfDefined(result, 'email', firstDefined(row.email, rowData.email));
  addIfDefined(result, 'phone', firstDefined(row.phone, rowData.phone));
  addIfDefined(result, 'company', firstDefined(row.company, rowData.company));
  addIfDefined(result, 'notes', firstDefined(row.notes, rowData.notes));
  addIfDefined(result, 'color', firstDefined(row.color, rowData.color));
  addIfDefined(result, 'status', firstDefined(row.status, rowData.status));
  addIfDefined(result, 'urgency', firstDefined(row.urgency, rowData.urgency));
  addIfDefined(result, 'tags', firstDefined(row.tags, rowData.tags));
  addIfDefined(result, 'assignees', firstDefined(row.assignees, rowData.assignees));
  addIfDefined(result, 'archived', firstDefined(row.archived, rowData.archived));
  addIfDefined(result, 'budget', budgetDollars(row));
  addIfDefined(result, 'hourlyRate', rateDollars(row));
  addIfDefined(result, 'estimateMinutes', firstDefined(row.estimateMinutes, row.estimate_minutes, rowData.estimateMinutes));
  addIfDefined(result, 'actualMinutes', firstDefined(row.actualMinutes, row.actual_minutes, rowData.actualMinutes));

  const dateRange = firstDefined(row.dateRange, row.date_range, row.due_date, row.start_date, rowData.dateRange);
  addIfDefined(result, 'dateRange', dateRange);
  addIfDefined(result, 'startDate', timestampToMillis(firstDefined(row.startDate, row.start_date, rowData.startDate)));
  addIfDefined(result, 'endDate', timestampToMillis(firstDefined(row.endDate, row.end_date, rowData.endDate)));
  addIfDefined(result, 'completedAt', timestampToMillis(firstDefined(row.completedAt, row.completed_at, rowData.completedAt)));
  addIfDefined(result, 'archivedAt', timestampToMillis(firstDefined(row.archivedAt, row.archived_at, rowData.archivedAt)));
  addIfDefined(result, 'deletedAt', timestampToMillis(firstDefined(row.deletedAt, row.deleted_at, rowData.deletedAt)));
  
  // Columns are authoritative, including a cleared reference. After a project
  // or task is deleted the column is null while JSONB can still hold the old id.
  if (Object.prototype.hasOwnProperty.call(row, 'project_id')) {
    result.projectId = row.project_id ?? null;
  } else if (row.project_id) {
    result.projectId = row.project_id;
  }
  if (Object.prototype.hasOwnProperty.call(row, 'client_id')) {
    result.clientId = row.client_id ?? null;
  } else if (row.client_id) {
    result.clientId = row.client_id;
  }
  if (Object.prototype.hasOwnProperty.call(row, 'task_id')) {
    result.taskId = row.task_id ?? null;
  } else if (row.task_id) {
    result.taskId = row.task_id;
  }
  // Prefer the JSONB duration when both copies exist. A legacy PUT could edit
  // data.durationSeconds and leave the column behind, and the owner report
  // reads this repaired value. A JSONB 0 must not wipe a column that already
  // holds the logged hours.
  const dataDuration = rowData.durationSeconds;
  const columnDuration = row.duration_seconds;
  if (
    typeof dataDuration === 'number' &&
    Number.isFinite(dataDuration) &&
    (dataDuration > 0 || !(typeof columnDuration === 'number' && columnDuration > 0))
  ) {
    result.durationSeconds = dataDuration;
  } else if (columnDuration !== undefined) {
    result.durationSeconds = columnDuration;
  }
  if (row.billable !== undefined) result.billable = row.billable;

  // Session bounds: columns are authoritative once the edge function writes them,
  // but older deployed PUTs only updated data.startedAt in JSONB. When column and
  // JSONB disagree by >60s, prefer the value that agrees with durationSeconds + endedAt.
  if (entityKind === 'session') {
    const colStarted = row.started_at ? new Date(row.started_at).getTime() : undefined;
    const dataStarted = timestampToMillis(rowData.startedAt);
    const colEnded = row.ended_at ? new Date(row.ended_at).getTime() : undefined;
    const dataEnded = timestampToMillis(rowData.endedAt);
    const duration = firstDefined(result.durationSeconds, row.duration_seconds, rowData.durationSeconds);

    result.startedAt = pickConsistentBound(colStarted, dataStarted, colEnded ?? dataEnded, duration, 'start');
    const ended = pickConsistentBound(colEnded, dataEnded, result.startedAt, duration, 'end');
    if (ended !== undefined) result.endedAt = ended;
  } else {
    if (row.started_at) result.startedAt = new Date(row.started_at).getTime();
    if (row.ended_at) result.endedAt = new Date(row.ended_at).getTime();
  }
  if (row.paused !== undefined) result.paused = row.paused;
  
  // Handle timestamp fields from JSONB data
  if (result.completedAt && typeof result.completedAt === 'string') {
    result.completedAt = new Date(result.completedAt).getTime();
  }
  if (result.archivedAt && typeof result.archivedAt === 'string') {
    result.archivedAt = new Date(result.archivedAt).getTime();
  }
  if (result.deletedAt && typeof result.deletedAt === 'string') {
    result.deletedAt = new Date(result.deletedAt).getTime();
  }

  // Normalize legacy task status values
  if (result.status === 'in_progress') {
    result.status = 'doing';
  }

  if (entityKind === 'task') {
    if (!result.title || (typeof result.title === 'string' && !result.title.trim())) {
      result.title = fallbackLabel('New test task', row.id);
    }
    if (!result.urgency) {
      result.urgency = 'normal';
    }
    if (!result.status) {
      result.status = 'todo';
    }
  }

  if (entityKind === 'project') {
    if (!result.name || (typeof result.name === 'string' && !result.name.trim())) {
      result.name = fallbackLabel('New test project', row.id);
    }
    if (!result.color) {
      result.color = 'indigo';
    }
    if (result.billable === undefined) {
      result.billable = false;
    }
  }

  if (entityKind === 'client' && (!result.name || (typeof result.name === 'string' && !result.name.trim()))) {
    result.name = fallbackLabel('New test client', row.id);
  }

  if (entityKind === 'session') {
    addIfDefined(result, 'taskTitle', firstDefined(row.task_title, rowData.taskTitle, rowData.title));
    addIfDefined(result, 'projectName', firstDefined(row.project_name, rowData.projectName));
  }

  // Normalize legacy dateRange object to string and extract nested completedAt
  if (result.dateRange && typeof result.dateRange === 'object') {
    const legacyDay = (value: unknown): string | undefined => {
      if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) {
        return value.trim();
      }
      const date = typeof value === 'number' ? new Date(value) : new Date(String(value ?? ''));
      if (isNaN(date.getTime())) return undefined;
      // Date-only strings parse as UTC midnight, so the ISO day is the stored day.
      // Epoch values keep the instant: the server has no account timezone, and
      // the client places that instant on the viewer's calendar day.
      if (typeof value === 'number' || (typeof value === 'string' && value.includes('T'))) {
        return date.toISOString();
      }
      return date.toISOString().split('T')[0];
    };
    if (result.dateRange.dueDate) {
      const day = legacyDay(result.dateRange.dueDate);
      if (day) result.dateRange = day;
    } else if (result.dateRange.startDate) {
      const day = legacyDay(result.dateRange.startDate);
      if (day) result.dateRange = day;
    } else {
      result.dateRange = undefined;
    }
    // Extract nested completedAt if top-level is missing
    if (!result.completedAt && row.data?.dateRange?.completedAt) {
      const comp = typeof row.data.dateRange.completedAt === 'number'
        ? row.data.dateRange.completedAt
        : new Date(row.data.dateRange.completedAt).getTime();
      if (!isNaN(comp)) {
        result.completedAt = comp;
      }
    }
  }
  
  return result;
}
