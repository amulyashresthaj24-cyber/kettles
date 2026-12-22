# Supabase Edge Functions — Claude Guide

## Structure
```
supabase/functions/
  _shared/
    cors.ts        # corsHeaders + handleCors(req) + withCors(handler) — per-request origin allowlist
    supabase.ts    # getSupabaseClient(req) — auth-aware client; getServiceRoleClient() — bypasses RLS
    validators.ts  # body parsing, validation, ownership checks, money fields, response shaping
    paging.ts      # fetchAllPages — list queries past the 1000-row max_rows cap
    throttle.ts    # MemoryThrottle — fallback for the report-share password limit
    *.test.ts      # run by `npm test` under Node
    character-catalog.ts  # Game Mode items, prices and limits; shared with src/lib/rpg/
  projects/index.ts
  tasks/index.ts
  sessions/index.ts
  clients/index.ts
  analytics/index.ts
  report-shares/index.ts    # owner CRUD + public POST /view (verify_jwt=false in supabase/config.toml)
  google-calendar/index.ts  # Google OAuth connection + read-only events
  character/index.ts        # Game Mode profile, awards, purchases, custom rewards
```

## Pattern

Every function follows this except `report-shares`, which handles its public `POST /view` before the auth guard.

```typescript
serve(withCors(async (req) => {                 // 0. withCors sets the allowed origin on every response
  const corsResponse = handleCors(req);          // 1. CORS preflight
  if (corsResponse) return corsResponse;

  const supabase = getSupabaseClient(req);        // 2. Auth-aware client
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return 401;                          // 3. Auth guard

  // 4. Route on req.method + URL path
  // 5. Return JSON with corsHeaders; on error, publicErrorMessage(error) with a 500
}));
```

## Conventions
- Money fields (`hourlyRate`, `budget`): run bodies through `normalizeMoneyFields()`, merge with `mergeEntityData()` so an explicit `null` clears the key, and read rates with `rateDollars()` / `budgetDollars()` (they convert `*_cents` columns). Rate precedence is project → client → none.
- All responses: `{ ...corsHeaders, 'Content-Type': 'application/json' }`. The handler must be wrapped in `withCors`, which replaces the `*` origin with the caller's origin if it is on the allowlist (defaults in `_shared/cors.ts`, extra origins via the `CORS_ALLOWED_ORIGINS` secret, e.g. `https://kettles-*.vercel.app`)
- A new HTTP method also has to be added to `Access-Control-Allow-Methods` in `_shared/cors.ts`, or browsers block it at preflight
- ID from URL: `pathParts[pathParts.length - 1]` in the CRUD functions; `google-calendar` and `report-shares` route on sub-paths. Always validate IDs with `validateUUID()`
- Request bodies: read with `readJsonBody()` (64 KB limit; return 413 for `Request too large`, otherwise 400), then `sanitizeData()` before anything goes into the `data` column
- Foreign keys from the client (`projectId`, `clientId`, `taskId`): check with `assertOwnedRow()` before writing
- Errors: return `publicErrorMessage(error)`, never the raw database message
- Updates shallow-merge into the `data` JSONB column, so nested arrays and objects are replaced whole
- Lists that can pass 1000 rows: use `fetchAllPages()` with a total order (end with `id`), and build a fresh query on each call
- Changes that must be atomic or idempotent go in a Postgres function called with `supabase.rpc()`
- RLS enforced by Supabase — always filter by `user_id` anyway as defense-in-depth
- `getServiceRoleClient()` skips RLS, so the `user_id` filter is the only protection there. Only `report-shares` and `google-calendar` use it
- Changes that must be atomic or idempotent go in a Postgres function called with `supabase.rpc()`, as in `character` awards and purchases
- `character-catalog.ts` is imported by the web app too: no Deno or URL imports in it. Prices, slots and levels must match `src/lib/rpg/catalog.ts` (`catalog-sync.test.ts` checks)
- Deno runtime — use `https://deno.land/std@0.168.0/` imports, not npm. `supabase-js` comes from `esm.sh`, pinned in `_shared/supabase.ts`

## Secrets

| Secret | Used by |
|--------|---------|
| `SERVICE_ROLE_KEY` | `getServiceRoleClient()`. Note the name: not `SUPABASE_SERVICE_ROLE_KEY` |
| `CORS_ALLOWED_ORIGINS` | Extra allowed origins (optional) |
| `SITE_URL` or `APP_URL` | Public address in report share links (optional) |
| `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` | `google-calendar` |
| `GOOGLE_OAUTH_REDIRECT_URIS` or `GOOGLE_OAUTH_REDIRECT_URI` | `google-calendar` |

## Deploy
```bash
npm run deploy:functions                    # all functions
supabase functions deploy <function-name>   # one function
```

Add a new function to the `deploy:functions` script in `package.json`, or it is left out of full deploys.
