import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { getSupabaseClient } from '../_shared/supabase.ts';
import { corsHeaders, handleCors, withCors } from '../_shared/cors.ts';
import { formatEntityResponse, rateDollars, publicErrorMessage } from '../_shared/validators.ts';
import { fetchAllPages } from '../_shared/paging.ts';
import { SESSION_ENDED_AT_MISSING, sessionEndedSinceOr } from '../_shared/session-end-window.ts';

/** Column `ended_at` can drift from JSONB. Fetch a padded window, then refilter. */
const SESSION_END_PAD_MS = 14 * 24 * 60 * 60 * 1000;

type SessionRow = {
  duration_seconds: number | null;
  billable: boolean | null;
  project_id: string | null;
  started_at: string;
  ended_at: string | null;
  data?: { state?: string; endedAt?: number | string; isDraft?: boolean } | null;
};

/**
 * Project ID -> effective hourly rate in dollars. Mirrors the client pipeline
 * in src/lib/rates.ts: project rate wins over client rate, unset earns nothing.
 */
async function loadProjectRates(
  supabase: any,
  userId: string
): Promise<Map<string, number>> {
  const [projects, clients] = await Promise.all([
    fetchAllPages((from, to) =>
      supabase.from('projects').select('*').eq('user_id', userId).order('id', { ascending: true }).range(from, to)
    ),
    fetchAllPages((from, to) =>
      supabase.from('clients').select('*').eq('user_id', userId).order('id', { ascending: true }).range(from, to)
    ),
  ]);

  const clientRates = new Map<string, number>();
  (clients || []).forEach((c: any) => {
    const rate = rateDollars(c);
    if (rate != null) clientRates.set(c.id, rate);
  });

  const projectRates = new Map<string, number>();
  (projects || []).forEach((p: any) => {
    const own = rateDollars(p);
    const rate = own ?? (p.client_id ? clientRates.get(p.client_id) : undefined);
    if (rate != null && rate > 0) projectRates.set(p.id, rate);
  });
  return projectRates;
}

function earningsCents(seconds: number, dollarsPerHour: number): number {
  if (!(dollarsPerHour > 0) || !(seconds > 0)) return 0;
  return Math.round(dollarsPerHour * 100 * (seconds / 3600));
}

function sessionSeconds(row: SessionRow): number {
  const repaired = formatEntityResponse(row)?.durationSeconds;
  if (typeof repaired === 'number' && Number.isFinite(repaired)) return Math.max(0, repaired);
  return row.duration_seconds || 0;
}

function endedAtIso(row: SessionRow): string | null {
  const repaired = formatEntityResponse(row)?.endedAt;
  if (typeof repaired === 'number' && Number.isFinite(repaired)) {
    return new Date(repaired).toISOString();
  }
  if (row.ended_at) return row.ended_at;
  const ended = row.data && typeof row.data === 'object' ? (row.data as { endedAt?: unknown }).endedAt : undefined;
  if (typeof ended === 'number' && Number.isFinite(ended)) return new Date(ended).toISOString();
  if (typeof ended === 'string' && ended) {
    const ms = Date.parse(ended);
    if (!Number.isNaN(ms)) return new Date(ms).toISOString();
  }
  return null;
}

/** Confirmed, finished sessions only — same rule as the report and invoices. */
function isConfirmedRow(row: SessionRow): boolean {
  if (!endedAtIso(row)) return false;
  const data = row.data && typeof row.data === 'object' ? row.data : undefined;
  if (data?.isDraft === true) return false;
  const state = data?.state;
  return state == null || state === 'confirmed';
}

function utcDayStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Monday 00:00 UTC of the ISO week containing `day`. */
function utcMondayStart(day: Date): Date {
  const start = new Date(day);
  const dow = start.getUTCDay();
  const offset = dow === 0 ? -6 : 1 - dow;
  start.setUTCDate(start.getUTCDate() + offset);
  return start;
}

async function loadSessions(
  supabase: any,
  userId: string,
  columns: string,
  endedSince?: string
): Promise<SessionRow[]> {
  const dated = await fetchAllPages((from, to) => {
    let query = supabase
      .from('sessions')
      .select(columns)
      .eq('user_id', userId);
    // Include rows whose JSONB end drifted away from the column. Pad the
    // window so a stale column can still be repaired from JSONB afterwards.
    if (endedSince) {
      const paddedMs = new Date(endedSince).getTime() - SESSION_END_PAD_MS;
      const padded = new Date(paddedMs).toISOString();
      query = query.or(sessionEndedSinceOr(padded, paddedMs));
    }
    return query
      .order('ended_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to);
  });
  if (!endedSince) return dated;
  // JSONB-only ends have an empty column, so they never match the dated window.
  const missingEnd = await fetchAllPages((from, to) =>
    supabase
      .from('sessions')
      .select(columns)
      .eq('user_id', userId)
      .or(SESSION_ENDED_AT_MISSING)
      .order('id', { ascending: true })
      .range(from, to)
  );
  const seen = new Set<string>();
  const rows: SessionRow[] = [];
  for (const row of [...dated, ...missingEnd] as Array<SessionRow & { id?: string }>) {
    if (typeof row.id === 'string') {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
    }
    rows.push(row);
  }
  return rows;
}

serve(withCors(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const supabase = getSupabaseClient(req);
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const url = new URL(req.url);
  const type = url.searchParams.get('type') || 'dashboard';

  try {
    switch (type) {
      case 'dashboard': {
        const today = utcDayStart();
        const todayISO = today.toISOString();
        const weekStartISO = utcMondayStart(today).toISOString();

        const [todaySessionsRaw, weekSessionsRaw, tasks] = await Promise.all([
          loadSessions(
            supabase,
            user.id,
            'id, started_at, duration_seconds, billable, ended_at, data',
            todayISO
          ),
          loadSessions(
            supabase,
            user.id,
            'id, started_at, duration_seconds, billable, project_id, ended_at, data',
            weekStartISO
          ),
          fetchAllPages((from, to) =>
            supabase
              .from('tasks')
              .select('data')
              .eq('user_id', user.id)
              .order('id', { ascending: true })
              .range(from, to)
          ),
        ]);

        const todaySessions = todaySessionsRaw.filter(
          (row) => isConfirmedRow(row) && (endedAtIso(row) ?? '') >= todayISO
        );
        const weekSessions = weekSessionsRaw.filter(
          (row) => isConfirmedRow(row) && (endedAtIso(row) ?? '') >= weekStartISO
        );

        const todayTracked = todaySessions.reduce((acc, s) => acc + sessionSeconds(s), 0);
        const weekTracked = weekSessions.reduce((acc, s) => acc + sessionSeconds(s), 0);
        
        const weekBillableSeconds = weekSessions
          .filter(s => s.billable)
          .reduce((acc, s) => acc + sessionSeconds(s), 0);

        const liveTasks = (tasks || []).filter((t: any) => !t.data?.archived && !t.data?.deletedAt);
        const taskStats = {
          total: liveTasks.length,
          completed: liveTasks.filter((t: any) => t.data?.status === 'done').length,
          inProgress: liveTasks.filter((t: any) => t.data?.status === 'doing' || t.data?.status === 'in_progress').length,
          todo: liveTasks.filter((t: any) => t.data?.status === 'todo').length,
        };

        const projectRates = await loadProjectRates(supabase, user.id);

        const weekBillableCents = weekSessions
          .filter(s => s.billable)
          .reduce((acc, s) => {
            const rate = s.project_id ? projectRates.get(s.project_id) ?? 0 : 0;
            return acc + earningsCents(sessionSeconds(s), rate);
          }, 0);

        return new Response(JSON.stringify({
          todayTracked: {
            seconds: todayTracked,
            minutes: Math.floor(todayTracked / 60),
            hours: (todayTracked / 3600).toFixed(1),
            sessions: todaySessions.length,
          },
          weekTracked: {
            seconds: weekTracked,
            minutes: Math.floor(weekTracked / 60),
            hours: (weekTracked / 3600).toFixed(1),
            sessions: weekSessions.length,
          },
          weekBillable: {
            seconds: weekBillableSeconds,
            minutes: Math.floor(weekBillableSeconds / 60),
            hours: (weekBillableSeconds / 3600).toFixed(1),
            sessions: weekSessions.filter(s => s.billable).length,
            cents: weekBillableCents,
            dollars: (weekBillableCents / 100).toFixed(2),
          },
          taskStats: {
            ...taskStats,
            completionRate: taskStats.total > 0 
              ? Math.round((taskStats.completed / taskStats.total) * 100) 
              : 0,
          },
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'projects': {
        const sessions = (await loadSessions(
          supabase,
          user.id,
          'id, project_id, duration_seconds, billable, started_at, ended_at, data'
        )).filter(isConfirmedRow);

        const rates = await loadProjectRates(supabase, user.id);

        const projectStats = sessions.reduce((acc, s) => {
          const pid = s.project_id || 'unassigned';
          if (!acc[pid]) {
            acc[pid] = { 
              totalSeconds: 0, 
              billableSeconds: 0, 
              sessions: 0,
              hourlyRate: rates.get(pid) ?? 0,
              earningsCents: 0,
              lastSession: s.started_at 
            };
          }
          acc[pid].totalSeconds += sessionSeconds(s);
          if (s.billable) {
            acc[pid].billableSeconds += sessionSeconds(s);
            acc[pid].earningsCents += earningsCents(sessionSeconds(s), acc[pid].hourlyRate);
          }
          acc[pid].sessions++;
          if (s.started_at > acc[pid].lastSession) {
            acc[pid].lastSession = s.started_at;
          }
          return acc;
        }, {} as Record<string, any>);

        return new Response(JSON.stringify({ projectStats }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'time-distribution': {
        const days = Number(url.searchParams.get('days') || '30');
        if (!Number.isInteger(days) || days < 1 || days > 366) {
          return new Response(JSON.stringify({ error: 'days must be an integer from 1 to 366' }), {
            status: 400,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        const startDate = new Date();
        startDate.setUTCDate(startDate.getUTCDate() - days);
        
        const sessions = (await loadSessions(
          supabase,
          user.id,
          'id, started_at, ended_at, duration_seconds, billable, data',
          startDate.toISOString()
        )).filter(
          (row) => isConfirmedRow(row) && (endedAtIso(row) ?? '') >= startDate.toISOString()
        );

        const dailyStats = sessions.reduce((acc, s) => {
          const stamp = endedAtIso(s) || s.started_at;
          const date = stamp.split('T')[0];
          if (!acc[date]) {
            acc[date] = { total: 0, billable: 0, sessions: 0 };
          }
          acc[date].total += sessionSeconds(s);
          if (s.billable) acc[date].billable += sessionSeconds(s);
          acc[date].sessions++;
          return acc;
        }, {} as Record<string, any>);

        return new Response(JSON.stringify({ dailyStats }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      default:
        return new Response(JSON.stringify({ error: 'Unknown analytics type' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }
  } catch (error: unknown) {
    return new Response(JSON.stringify({ error: publicErrorMessage(error) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}));
