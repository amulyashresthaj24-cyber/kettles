# Supabase Edge Functions — Claude Guide

  ## Structure
```
supabase/functions/
  _shared/
    cors.ts        # corsHeaders + handleCors(req) + withCors(handler) — per-request origin allowlist
    supabase.ts    # getSupabaseClient(req) — auth-aware client; getServiceRoleClient()
    validators.ts  # validateUUID, validateRequired, sanitizeData, formatEntityResponse
    paging.ts      # fetchAllPages — list queries past the 1000-row max_rows cap
  projects/index.ts
  tasks/index.ts
  sessions/index.ts
  clients/index.ts
  analytics/index.ts
  report-shares/index.ts  # owner CRUD + public POST /view (verify_jwt=false)
```

## Pattern (every function)
```typescript
serve(withCors(async (req) => {                 // 0. withCors sets the allowed origin on every response
  const corsResponse = handleCors(req);          // 1. CORS preflight
  if (corsResponse) return corsResponse;

  const supabase = getSupabaseClient(req);        // 2. Auth-aware client
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return 401;                          // 3. Auth guard

  // 4. Route on req.method + URL path
  // 5. Return JSON with corsHeaders
}));
```

## Conventions
- Money fields (`hourlyRate`, `budget`): run bodies through `normalizeMoneyFields()`, merge with `mergeEntityData()` so an explicit `null` clears the key, and read rates with `rateDollars()` / `budgetDollars()` (they convert `*_cents` columns). Rate precedence is project → client → none.
- All responses: `{ ...corsHeaders, 'Content-Type': 'application/json' }`. The handler must be wrapped in `withCors`, which replaces the `*` origin with the caller's origin if it is on the allowlist (defaults in `_shared/cors.ts`, extra origins via the `CORS_ALLOWED_ORIGINS` secret, e.g. `https://kettles-*.vercel.app`)
- ID from URL: `pathParts[pathParts.length - 1]` — always validate with `validateUUID()`
- RLS enforced by Supabase — always filter by `user_id` anyway as defense-in-depth
- Deno runtime — use `https://deno.land/std@0.168.0/` imports, not npm

## Deploy
```bash
supabase functions deploy <function-name>
```
