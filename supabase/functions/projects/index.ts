import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { getSupabaseClient } from '../_shared/supabase.ts';
import { corsHeaders, handleCors, withCors } from '../_shared/cors.ts';
import {
  validateUUID,
  validateRequired,
  sanitizeData,
  normalizeBilledThrough,
  formatEntityResponse,
  normalizeMoneyFields,
  mergeEntityData,
  assertOwnedRow,
  readJsonBody,
  publicErrorMessage,
  isMissingRow,
  normalizeLogoPath,
  canonicalLogoPath,
  PROJECT_LOGO_BUCKET,
} from '../_shared/validators.ts';
import { fetchAllPages } from '../_shared/paging.ts';
import { findByClientKey, isUniqueViolation, readClientKey } from '../_shared/client-key.ts';

const jsonHeaders = { ...corsHeaders, 'Content-Type': 'application/json' };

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
        if (id && id !== 'projects') {
          if (!validateUUID(id)) {
            return new Response(JSON.stringify({ error: 'Invalid project ID' }), {
              status: 400,
              headers: jsonHeaders,
            });
          }
          
          const { data, error } = await supabase
            .from('projects')
            .select('*')
            .eq('id', id)
            .eq('user_id', user.id)
            .single();
          
          if (error) {
            if (isMissingRow(error)) {
              return new Response(JSON.stringify({ error: 'Project not found' }), {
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
        
        const data = await fetchAllPages((from, to) =>
          supabase
            .from('projects')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false })
            .order('id', { ascending: true })
            .range(from, to)
        );

        return new Response(JSON.stringify({ projects: data.map(formatEntityResponse) }), {
          headers: jsonHeaders,
        });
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
        const validation = validateRequired(body, ['name']);
        if (validation) {
          return new Response(JSON.stringify({ error: validation }), {
            status: 400,
            headers: jsonHeaders,
          });
        }

        const money = normalizeMoneyFields(sanitizeData(body));
        if (money.error) {
          return new Response(JSON.stringify({ error: money.error }), {
            status: 400,
            headers: jsonHeaders,
          });
        }
        const logo = normalizeLogoPath(money.data, user.id);
        if (logo.error) {
          return new Response(JSON.stringify({ error: logo.error }), {
            status: 400,
            headers: jsonHeaders,
          });
        }
        const billed = normalizeBilledThrough(logo.data);
        if (billed.error) {
          return new Response(JSON.stringify({ error: billed.error }), {
            status: 400,
            headers: jsonHeaders,
          });
        }

        const clientKey = readClientKey(body.clientKey);
        if (clientKey) billed.data.clientKey = clientKey;

        const insertData: any = {
          user_id: user.id,
          data: mergeEntityData({}, billed.data),
        };

        if (body.clientId) {
          const clientErr = await assertOwnedRow(
            supabase,
            'clients',
            body.clientId,
            user.id,
            'client ID'
          );
          if (clientErr) {
            return new Response(JSON.stringify({ error: clientErr }), {
              status: 400,
              headers: jsonHeaders,
            });
          }
          insertData.client_id = body.clientId;
        }

        const replayProject = async (existing: Record<string, any>) => {
          const { data, error } = await supabase
            .from('projects')
            .update({
              client_id: insertData.client_id ?? existing.client_id ?? null,
              data: mergeEntityData(existing.data, billed.data),
            })
            .eq('id', existing.id)
            .eq('user_id', user.id)
            .select()
            .single();
          if (error) throw error;
          return data;
        };

        if (clientKey) {
          const existing = await findByClientKey(supabase, 'projects', user.id, clientKey);
          if (existing) {
            return new Response(JSON.stringify(formatEntityResponse(await replayProject(existing))), {
              status: 200,
              headers: jsonHeaders,
            });
          }
        }

        const { data, error } = await supabase
          .from('projects')
          .insert(insertData)
          .select()
          .single();
        
        if (error) {
          if (clientKey && isUniqueViolation(error)) {
            const existing = await findByClientKey(supabase, 'projects', user.id, clientKey);
            if (existing) {
              return new Response(JSON.stringify(formatEntityResponse(await replayProject(existing))), {
                status: 200,
                headers: jsonHeaders,
              });
            }
          }
          throw error;
        }
        return new Response(JSON.stringify(formatEntityResponse(data)), {
          status: 201,
          headers: jsonHeaders,
        });
      }

      case 'PUT': {
        if (!id) {
          return new Response(JSON.stringify({ error: 'Project ID required' }), {
            status: 400,
            headers: jsonHeaders,
          });
        }
        if (!validateUUID(id)) {
          return new Response(JSON.stringify({ error: 'Invalid project ID' }), {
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
          .from('projects')
          .select('data')
          .eq('id', id)
          .eq('user_id', user.id)
          .single();

        if (fetchError) {
          if ((fetchError as { code?: string }).code === 'PGRST116') {
            return new Response(JSON.stringify({ error: 'Project not found' }), {
              status: 404,
              headers: jsonHeaders,
            });
          }
          throw fetchError;
        }

        const money = normalizeMoneyFields(sanitizeData(body));
        if (money.error) {
          return new Response(JSON.stringify({ error: money.error }), {
            status: 400,
            headers: jsonHeaders,
          });
        }
        const logo = normalizeLogoPath(money.data, user.id);
        if (logo.error) {
          return new Response(JSON.stringify({ error: logo.error }), {
            status: 400,
            headers: jsonHeaders,
          });
        }
        const billed = normalizeBilledThrough(logo.data);
        if (billed.error) {
          return new Response(JSON.stringify({ error: billed.error }), {
            status: 400,
            headers: jsonHeaders,
          });
        }

        const previousLogo = canonicalLogoPath(currentData?.data?.logoPath, user.id);
        const mergedData = mergeEntityData(currentData?.data, billed.data);
        
        const updateData: any = { data: mergedData };
        
        if (body.clientId !== undefined) {
          if (body.clientId) {
            const clientErr = await assertOwnedRow(
              supabase,
              'clients',
              body.clientId,
              user.id,
              'client ID'
            );
            if (clientErr) {
              return new Response(JSON.stringify({ error: clientErr }), {
                status: 400,
                headers: jsonHeaders,
              });
            }
            updateData.client_id = body.clientId;
          } else {
            updateData.client_id = null;
          }
        }

        const { data, error } = await supabase
          .from('projects')
          .update(updateData)
          .eq('id', id)
          .eq('user_id', user.id)
          .select()
          .single();
        
        if (error) throw error;

        const nextLogo = canonicalLogoPath(mergedData?.logoPath, user.id);
        if (previousLogo && previousLogo !== nextLogo) {
          try {
            await supabase.storage.from(PROJECT_LOGO_BUCKET).remove([previousLogo]);
          } catch (removeError) {
            console.error('[project-logo]', removeError);
          }
        }

        return new Response(JSON.stringify(formatEntityResponse(data)), {
          headers: jsonHeaders,
        });
      }

      case 'DELETE': {
        if (!id) {
          return new Response(JSON.stringify({ error: 'Project ID required' }), {
            status: 400,
            headers: jsonHeaders,
          });
        }
        if (!validateUUID(id)) {
          return new Response(JSON.stringify({ error: 'Invalid project ID' }), {
            status: 400,
            headers: jsonHeaders,
          });
        }

        const { data: existing } = await supabase
          .from('projects')
          .select('data')
          .eq('id', id)
          .eq('user_id', user.id)
          .maybeSingle();

        const { error } = await supabase
          .from('projects')
          .delete()
          .eq('id', id)
          .eq('user_id', user.id);
        
        if (error) throw error;

        const previousLogo = canonicalLogoPath(existing?.data?.logoPath, user.id);
        if (previousLogo) {
          try {
            await supabase.storage.from(PROJECT_LOGO_BUCKET).remove([previousLogo]);
          } catch (removeError) {
            console.error('[project-logo]', removeError);
          }
        }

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
