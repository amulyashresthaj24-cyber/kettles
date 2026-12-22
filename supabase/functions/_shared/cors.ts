/**
 * CORS for every edge function.
 *
 * Responses spread `corsHeaders` for the method/header lists. The origin is
 * decided per request by `withCors`, which wraps each function's handler: a
 * browser origin on the allowlist is echoed back, any other gets no
 * Access-Control-Allow-Origin at all, so the browser refuses to hand the
 * response to that page. Requests without an Origin (curl, the browser
 * extension's service worker, server-to-server) are unaffected.
 *
 * Allowed: the production site, local dev, the desktop app's webview, plus
 * anything in the CORS_ALLOWED_ORIGINS secret (comma-separated; one `*` is
 * allowed in the host, e.g. `https://kettles-*.vercel.app` for previews).
 */

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
};

const DEFAULT_ALLOWED_ORIGINS = [
  'https://www.kettles.works',
  'https://kettles.works',
  'http://localhost:3000',
  // Tauri v2 webview origins (Windows serves http://tauri.localhost by default).
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
];

function configuredOrigins(): string[] {
  let extra = '';
  try {
    extra = Deno.env.get('CORS_ALLOWED_ORIGINS') ?? '';
  } catch {
    // No env access (tests); defaults only.
  }
  return [
    ...DEFAULT_ALLOWED_ORIGINS,
    ...extra.split(',').map((o) => o.trim()).filter(Boolean),
  ];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** True when `origin` matches an allowlist entry exactly or by its one `*`. */
export function isAllowedOrigin(origin: string, allowed: string[] = configuredOrigins()): boolean {
  return allowed.some((entry) => {
    if (!entry.includes('*')) return entry === origin;
    const [before, after] = entry.split('*', 2);
    // The wildcard stands for one DNS label: no dots, no slashes.
    return new RegExp(`^${escapeRegExp(before)}[a-z0-9-]+${escapeRegExp(after)}$`, 'i').test(origin);
  });
}

/** Set the per-request origin headers on a response. */
export function applyCorsOrigin(req: Request, res: Response): Response {
  const headers = new Headers(res.headers);
  const origin = req.headers.get('Origin');
  if (origin && isAllowedOrigin(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
  } else {
    headers.delete('Access-Control-Allow-Origin');
  }
  const vary = headers.get('Vary');
  if (!vary || !/\borigin\b/i.test(vary)) headers.set('Vary', vary ? `${vary}, Origin` : 'Origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/** Wrap a function's handler so every response, errors included, gets the right origin. */
export function withCors(
  handler: (req: Request) => Response | Promise<Response>
): (req: Request) => Promise<Response> {
  return async (req: Request) => applyCorsOrigin(req, await handler(req));
}

export function handleCors(req: Request): Response | null {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  return null;
}
