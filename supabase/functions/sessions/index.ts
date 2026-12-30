import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { getSupabaseClient } from '../_shared/supabase.ts';
import { corsHeaders, handleCors, withCors } from '../_shared/cors.ts';
import {
  validateUUID,
  sanitizeData,
  formatEntityResponse,
  formatSessionWriteResponse,
  assertOwnedRow,
  readJsonBody,
  publicErrorMessage,
  isMissingRow,
  normalizeBilledThrough,
  mergeEntityData,
} from '../_shared/validators.ts';
import { fetchAllPages } from '../_shared/paging.ts';
import { SESSION_OPEN_OR, sessionRowIsOpen, sessionUpdateOpensTimer } from '../_shared/session-end-window.ts';
import { findByClientKey, isUniqueViolation, readClientKey } from '../_shared/client-key.ts';

const jsonHeaders = { ...corsHeaders, 'Content-Type': 'application/json' };

function isoFromTimestamp(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  const date =
    typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value.trim()))
      ? new Date(Number(value))
      : new Date(String(value));
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
}

async function replaySessionCreate(
  supabase: any,
  userId: string,
  existing: Record<string, any>,
  body: Record<string, any>,
  data: Record<string, any>,
  startedAt: string,
  endedAt: string | null,
  duration: number
) {
  // A lost create response can be retried after the hours were already
  // confirmed. Replaying the open create would reopen them.
  if (existing.ended_at && !endedAt) return existing;
  const updateData: Record<string, unknown> = {
    data: mergeEntityData(existing.data, data),
    started_at: startedAt,
    duration_seconds: duration,
    billable: Boolean(body.billable),
    ended_at: endedAt,
  };
  if (body.taskId !== undefined) {
    updateData.task_id = body.taskId && validateUUID(body.taskId) ? body.taskId : null;
  }
  if (body.projectId !== undefined) {
    updateData.project_id = body.projectId && validateUUID(body.projectId) ? body.projectId : null;
  }
  const { data: updated, error } = await supabase
    .from('sessions')
    .update(updateData)
    .eq('id', existing.id)
    .eq('user_id', userId)
    .select()
    .single();
  if (error) throw error;
  return updated;
}

function sessionResponse(data: any) {
  return formatSessionWriteResponse(data);
}

serve(withCors(async (req) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const supabase = getSupabaseClient(req);
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: jsonHeaders,
    });
  }

  const url = new URL(req.url);
  const pathParts = url.pathname.split('/').filter(Boolean);
  const id = pathParts.length > 1 ? pathParts[pathParts.length - 1] : null;

  try {
    switch (req.method) {
      case 'GET': {
        if (id && id !== 'sessions') {
          if (!validateUUID(id)) {
            return new Response(JSON.stringify({ error: 'Invalid session ID' }), {
              status: 400,
              headers: jsonHeaders,
            });
          }
          
          const { data, error } = await supabase
            .from('sessions')
            .select('*')
            .eq('id', id)
            .eq('user_id', user.id)
            .single();
          
          if (error) {
            if (isMissingRow(error)) {
              return new Response(JSON.stringify({ error: 'Session not found' }), {
                status: 404,
                headers: jsonHeaders,
              });
            }
            throw error;
          }
          
          return new Response(JSON.stringify(formatEntityResponse(data)), {
            headers: jsonHeaders,
          });
        }
        
        const taskId = url.searchParams.get('taskId');
        const projectId = url.searchParams.get('projectId');
        const activeOnly = url.searchParams.get('active') === 'true';
        // Incremental read: only rows changed at or after this time (ms), plus
        // the user's total row count so the client can tell whether its cache
        // still matches (a delete elsewhere, a lost cache) and read in full if
        // not. Only for the unfiltered list, which is what the client caches.
        if (taskId && !validateUUID(taskId)) {
          return new Response(JSON.stringify({ error: 'Invalid task ID' }), {
            status: 400,
            headers: jsonHeaders,
          });
        }
        if (projectId && !validateUUID(projectId)) {
          return new Response(JSON.stringify({ error: 'Invalid project ID' }), {
            status: 400,
            headers: jsonHeaders,
          });
        }

        const updatedSinceRaw = url.searchParams.get('updatedSince');
        const updatedSince =
          updatedSinceRaw && /^\d{1,15}$/.test(updatedSinceRaw) && !taskId && !projectId && !activeOnly
            ? Number(updatedSinceRaw)
            : null;

        // Paged: a single request stops at max_rows (1000), and past that
        // older sessions silently dropped out of reports.
        const data = await fetchAllPages((from, to) => {
          let query = supabase
            .from('sessions')
            .select('*')
            .eq('user_id', user.id);
          if (taskId) query = query.eq('task_id', taskId);
          if (projectId) query = query.eq('project_id', projectId);
          if (activeOnly) query = query.or(SESSION_OPEN_OR);
          if (updatedSince !== null) query = query.gte('updated_at', new Date(updatedSince).toISOString());
          return query
            .order('started_at', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to);
        });

        let total: number | undefined;
        let ids: string[] | undefined;
        if (updatedSince !== null) {
          // Ids, not just a count: one delete and one create elsewhere leaves
          // the total unchanged, and the client would keep the deleted row.
          const idRows = await fetchAllPages((from, to) =>
            supabase
              .from('sessions')
              .select('id')
              .eq('user_id', user.id)
              .order('id', { ascending: true })
              .range(from, to)
          );
          ids = idRows.map((row: { id: string }) => row.id);
          total = ids.length;
        }

        return new Response(
          JSON.stringify({
            sessions: data.map(formatEntityResponse),
            ...(total !== undefined ? { total } : {}),
            ...(ids !== undefined ? { ids } : {}),
          }),
          { headers: jsonHeaders }
        );
      }

      case 'POST': {
        const parsed = await readJsonBody(req);
        if (parsed.error) {
          return new Response(JSON.stringify({ error: parsed.error }), {
            status: parsed.error === 'Request too large' ? 413 : 400,
            headers: jsonHeaders,
          });
        }
        const body = parsed.body;

        const taskErr = await assertOwnedRow(supabase, 'tasks', body.taskId, user.id, 'task ID');
        if (taskErr) {
          return new Response(JSON.stringify({ error: taskErr }), {
            status: 400,
            headers: jsonHeaders,
          });
        }
        const projectErr = await assertOwnedRow(
          supabase,
          'projects',
          body.projectId,
          user.id,
          'project ID'
        );
        if (projectErr) {
          return new Response(JSON.stringify({ error: projectErr }), {
            status: 400,
            headers: jsonHeaders,
          });
        }

        const duration =
          typeof body.durationSeconds === 'number' && Number.isFinite(body.durationSeconds)
            ? Math.max(0, Math.floor(body.durationSeconds))
            : 0;
        
        const startedAt = isoFromTimestamp(body.startedAt || Date.now());
        if (!startedAt) {
          return new Response(JSON.stringify({ error: 'Invalid startedAt' }), {
            status: 400,
            headers: jsonHeaders,
          });
        }
        const endedAt = body.endedAt ? isoFromTimestamp(body.endedAt) : null;
        if (body.endedAt && !endedAt) {
          return new Response(JSON.stringify({ error: 'Invalid endedAt' }), {
            status: 400,
            headers: jsonHeaders,
          });
        }

        const created = normalizeBilledThrough(sanitizeData(body));
        if (created.error) {
          return new Response(JSON.stringify({ error: created.error }), {
            status: 400,
            headers: jsonHeaders,
          });
        }

        const clientKey = readClientKey(body.clientKey);
        if (clientKey) {
          created.data.clientKey = clientKey;
          const existing = await findByClientKey(supabase, 'sessions', user.id, clientKey);
          if (existing) {
            const replayed = await replaySessionCreate(supabase, user.id, existing, body, created.data, startedAt, endedAt, duration);
            return new Response(JSON.stringify(sessionResponse(replayed)), {
              status: 200,
              headers: jsonHeaders,
            });
          }
        }

        // One open timer per account. A second device or the companion
        // extension used to insert another running row beside the first.
        if (!endedAt) {
          const { data: openRows, error: openError } = await supabase
            .from('sessions')
            .select('id, ended_at, data')
            .eq('user_id', user.id)
            .or(SESSION_OPEN_OR);
          if (openError) throw openError;
          if ((openRows ?? []).some((row) => sessionRowIsOpen(row))) {
            return new Response(JSON.stringify({ error: 'A timer is already open' }), {
              status: 409,
              headers: jsonHeaders,
            });
          }
        }

        const insertData: any = {
          user_id: user.id,
          started_at: startedAt,
          duration_seconds: duration,
          billable: Boolean(body.billable),
          data: created.data,
        };
        
        if (body.taskId && validateUUID(body.taskId)) {
          insertData.task_id = body.taskId;
        }
        if (body.projectId && validateUUID(body.projectId)) {
          insertData.project_id = body.projectId;
        }
        if (endedAt) {
          insertData.ended_at = endedAt;
        }

        const { data, error } = await supabase
          .from('sessions')
          .insert(insertData)
          .select()
          .single();
        
        if (error) {
          if (clientKey && isUniqueViolation(error)) {
            const existing = await findByClientKey(supabase, 'sessions', user.id, clientKey);
            if (existing) {
              const replayed = await replaySessionCreate(supabase, user.id, existing, body, created.data, startedAt, endedAt, duration);
              return new Response(JSON.stringify(sessionResponse(replayed)), {
                status: 200,
                headers: jsonHeaders,
              });
            }
          }
          throw error;
        }
        
        return new Response(JSON.stringify(sessionResponse(data)), {
          status: 201,
          headers: jsonHeaders,
        });
      }

      case 'PUT': {
        if (!id) {
          return new Response(JSON.stringify({ error: 'Session ID required' }), {
            status: 400,
            headers: jsonHeaders,
          });
        }
        if (!validateUUID(id)) {
          return new Response(JSON.stringify({ error: 'Invalid session ID' }), {
            status: 400,
            headers: jsonHeaders,
          });
        }

        const parsed = await readJsonBody(req);
        if (parsed.error) {
          return new Response(JSON.stringify({ error: parsed.error }), {
            status: parsed.error === 'Request too large' ? 413 : 400,
            headers: jsonHeaders,
          });
        }
        const body = parsed.body;
        
        const { data: currentData, error: fetchError } = await supabase
          .from('sessions')
          .select('data, ended_at')
          .eq('id', id)
          .eq('user_id', user.id)
          .single();
        
        if (fetchError) {
          if ((fetchError as { code?: string }).code === 'PGRST116') {
            return new Response(JSON.stringify({ error: 'Session not found' }), {
              status: 404,
              headers: jsonHeaders,
            });
          }
          throw fetchError;
        }
        
        const patched = normalizeBilledThrough(sanitizeData(body));
        if (patched.error) {
          return new Response(JSON.stringify({ error: patched.error }), {
            status: 400,
            headers: jsonHeaders,
          });
        }

        const mergedData = mergeEntityData(currentData?.data, patched.data);
        const currentState = currentData?.data?.state;
        const currentConfirmed =
          currentState === 'confirmed' ||
          (!currentState && Boolean(currentData?.ended_at) && currentData?.data?.isDraft !== true);
        const nextState = mergedData?.state;
        const nextLive =
          nextState === 'running' ||
          nextState === 'paused' ||
          nextState === 'finishing' ||
          nextState === 'draft';
        // A queued pause or resume must not turn logged hours back into a timer.
        if (currentConfirmed && nextLive) {
          return new Response(JSON.stringify({ error: 'Those hours are already logged' }), {
            status: 409,
            headers: jsonHeaders,
          });
        }

        // Reviewing a saved draft opens a timer even though that row never
        // stored an end. Resume of an already-open row stays allowed.
        if (
          sessionUpdateOpensTimer(
            { ended_at: currentData?.ended_at, data: currentData?.data },
            nextState
          )
        ) {
          const { data: openRows, error: openError } = await supabase
            .from('sessions')
            .select('id, ended_at, data')
            .eq('user_id', user.id)
            .or(SESSION_OPEN_OR)
            .neq('id', id);
          if (openError) throw openError;
          if ((openRows ?? []).some((row) => sessionRowIsOpen(row))) {
            return new Response(JSON.stringify({ error: 'A timer is already open' }), {
              status: 409,
              headers: jsonHeaders,
            });
          }
        }
        
        const updateData: any = {
          data: mergedData,
        };
        
        if (body.durationSeconds !== undefined) {
          const duration = Number(body.durationSeconds);
          if (!Number.isFinite(duration) || duration < 0) {
            return new Response(JSON.stringify({ error: 'durationSeconds must be a non-negative number' }), {
              status: 400,
              headers: jsonHeaders,
            });
          }
          updateData.duration_seconds = Math.floor(duration);
        }
        if (body.billable !== undefined) {
          updateData.billable = Boolean(body.billable);
        }
        if (body.startedAt !== undefined) {
          const startedAt = isoFromTimestamp(body.startedAt);
          if (!startedAt) {
            return new Response(JSON.stringify({ error: 'Invalid startedAt' }), {
              status: 400,
              headers: jsonHeaders,
            });
          }
          updateData.started_at = startedAt;
        }
        if (body.endedAt !== undefined) {
          if (!body.endedAt) {
            // A stale resume must not reopen hours that were already confirmed.
            // Draft review and a leftover end stamp on a live timer still clear.
            // Older confirmed rows can have an end stamp and no state field.
            if (currentConfirmed && currentData?.ended_at) {
              return new Response(JSON.stringify({ error: 'Those hours are already logged' }), {
                status: 409,
                headers: jsonHeaders,
              });
            }
            updateData.ended_at = null;
          } else {
            const endedAt = isoFromTimestamp(body.endedAt);
            if (!endedAt) {
              return new Response(JSON.stringify({ error: 'Invalid endedAt' }), {
                status: 400,
                headers: jsonHeaders,
              });
            }
            updateData.ended_at = endedAt;
          }
        }
        if (body.taskId !== undefined) {
          if (body.taskId) {
            const taskErr = await assertOwnedRow(supabase, 'tasks', body.taskId, user.id, 'task ID');
            if (taskErr) {
              return new Response(JSON.stringify({ error: taskErr }), {
                status: 400,
                headers: jsonHeaders,
              });
            }
            updateData.task_id = body.taskId;
          } else {
            updateData.task_id = null;
          }
        }
        if (body.projectId !== undefined) {
          if (body.projectId) {
            const projectErr = await assertOwnedRow(
              supabase,
              'projects',
              body.projectId,
              user.id,
              'project ID'
            );
            if (projectErr) {
              return new Response(JSON.stringify({ error: projectErr }), {
                status: 400,
                headers: jsonHeaders,
              });
            }
            updateData.project_id = body.projectId;
          } else {
            updateData.project_id = null;
          }
        }

        const { data, error } = await supabase
          .from('sessions')
          .update(updateData)
          .eq('id', id)
          .eq('user_id', user.id)
          .select()
          .single();
        
        if (error) {
          if (isMissingRow(error)) {
            return new Response(JSON.stringify({ error: 'Session not found' }), {
              status: 404,
              headers: jsonHeaders,
            });
          }
          throw error;
        }
        
        return new Response(JSON.stringify(sessionResponse(data)), {
          headers: jsonHeaders,
        });
      }

      case 'DELETE': {
        if (!id) {
          return new Response(JSON.stringify({ error: 'Session ID required' }), {
            status: 400,
            headers: jsonHeaders,
          });
        }
        if (!validateUUID(id)) {
          return new Response(JSON.stringify({ error: 'Invalid session ID' }), {
            status: 400,
            headers: jsonHeaders,
          });
        }

        const { error } = await supabase
          .from('sessions')
          .delete()
          .eq('id', id)
          .eq('user_id', user.id);
        
        if (error) throw error;
        return new Response(JSON.stringify({ success: true }), {
          headers: jsonHeaders,
        });
      }

      default:
        return new Response(JSON.stringify({ error: 'Method not allowed' }), {
          status: 405,
          headers: corsHeaders,
        });
    }
  } catch (error: unknown) {
    return new Response(JSON.stringify({ error: publicErrorMessage(error) }), {
      status: 500,
      headers: jsonHeaders,
    });
  }
}));
