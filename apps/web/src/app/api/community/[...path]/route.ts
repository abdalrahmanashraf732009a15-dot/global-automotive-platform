import { NextResponse } from 'next/server';
import { clientAddress } from '@/lib/client-ip';
import { apiWithAuth, csrfOk } from '@/lib/server-auth';
import { closedSurfaceBody } from '@/lib/surface-flags';

/**
 * Proxy for the community API (apps/api/src/community). The browser only ever
 * talks to this origin, so the session cookie stays HttpOnly here and the
 * API's address never has to be public — the same shape as the part-offers
 * and newsletter handlers.
 *
 * Reads are public on the API (the feed and a post's comments); writes need
 * the session, which apiWithAuth attaches (refreshing once on a 401), and the
 * API's JwtAuthGuard decides. A signed-out write therefore comes back as the
 * API's own 401, which the feed turns into a sign-in prompt — never a fake
 * success. Writes also require X-Requested-With, which a cross-site form
 * cannot set without a CORS preflight.
 *
 * Only the community routes that exist are proxied, by explicit shape, so
 * this handler can never be used to reach another API resource:
 *   GET    /api/community/posts?sort=new|top   -> GET    /community/posts
 *   POST   /api/community/posts                -> POST   /community/posts
 *   GET    /api/community/posts/:id            -> GET    /community/posts/:id
 *   GET    /api/community/posts/:id/comments   -> GET    /community/posts/:id/comments
 *   POST   /api/community/posts/:id/comments   -> POST   /community/posts/:id/comments
 *   POST   /api/community/posts/:id/like       -> POST   /community/posts/:id/like
 *   POST   /api/community/posts/:id/save       -> POST   /community/posts/:id/save
 *   DELETE /api/community/posts/:id/like       -> DELETE /community/posts/:id/like
 *   DELETE /api/community/posts/:id/save       -> DELETE /community/posts/:id/save
 *   POST   /api/community/posts/:id/report     -> POST   /community/posts/:id/report
 *   DELETE /api/community/posts/:id            -> DELETE /community/posts/:id
 *   POST   /api/community/photos/upload        -> POST   /community/photos/upload
 *                                                 (branch review only; hard-closed
 *                                                 in production until durable
 *                                                 storage is proven)
 *   DELETE /api/community/photos/community/:user/:name
 *                                              -> DELETE /community/photos/community/:user/:name
 *                                                 (own uploaded photo file, or admin)
 *
 * The visitor's address is forwarded as a single x-forwarded-for value (see
 * lib/client-ip.ts, as the newsletter handler does) so the API's per-client
 * rate limit does not collapse every visitor into the web server's bucket.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function apiPathFor(method: string, path: string[]): string | null {
  if (path[0] === 'photos') {
    if (path.length === 2 && path[1] === 'upload' && method === 'POST')
      return '/community/photos/upload';
    if (
      path.length === 4 &&
      path[1] === 'community' &&
      /^[\w-]+$/.test(path[2]) &&
      /^[\w.-]+\.(jpg|png|webp)$/.test(path[3]) &&
      (method === 'GET' || method === 'DELETE')
    )
      return `/community/photos/community/${path[2]}/${path[3]}`;
    return null;
  }
  if (path[0] !== 'posts') return null;
  if (path.length === 1) return method === 'GET' || method === 'POST' ? '/community/posts' : null;
  if (!UUID.test(path[1])) return null;
  if (path.length === 2)
    return method === 'DELETE' || method === 'GET' ? `/community/posts/${path[1]}` : null;
  if (path.length !== 3) return null;
  const action = path[2];
  if (action === 'comments' && (method === 'GET' || method === 'POST'))
    return `/community/posts/${path[1]}/comments`;
  if ((action === 'like' || action === 'save' || action === 'report') && method === 'POST')
    return `/community/posts/${path[1]}/${action}`;
  if ((action === 'like' || action === 'save') && method === 'DELETE')
    return `/community/posts/${path[1]}/${action}`;
  return null;
}

async function proxy(req: Request, path: string[]) {
  if (req.method !== 'GET' && !csrfOk(req))
    return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const apiPath = apiPathFor(req.method, path);
  if (!apiPath) return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404 });
  /* Undoing a like/save is the community-viewer surface (the API gates it
     too); refuse here first while it is closed. Liking/saving stay open. */
  if (req.method === 'DELETE' && (path[2] === 'like' || path[2] === 'save')) {
    const closed = closedSurfaceBody('communityViewer');
    if (closed) return NextResponse.json(closed, { status: 403 });
  }
  /* Community photo upload is branch-review only: temporary local disk is
     not durable production storage (reviewer storage decision). Refuse at
     this origin before the API call; GET/DELETE of an existing photo stay
     open so supervision and removal keep working. */
  if (req.method === 'POST' && path[0] === 'photos' && path[1] === 'upload') {
    const closed = closedSurfaceBody('communityPhotoUpload');
    if (closed) return NextResponse.json(closed, { status: 403 });
  }

  // The feed's only query is the sort; pass exactly that, normalised the same
  // way the API normalises it, and nothing else the caller tacked on.
  const params = new URL(req.url).searchParams;
  const intParam = (name: string, fallback: number, max: number) => {
    const n = Number(params.get(name));
    return Number.isFinite(n) ? Math.min(Math.max(Math.trunc(n), 0), max) : fallback;
  };
  const query =
    req.method === 'GET' && path.length === 1 && path[0] === 'posts'
      ? `?sort=${params.get('sort') === 'top' ? 'top' : 'new'}&limit=${intParam('limit', 30, 100)}&offset=${intParam('offset', 0, 100000)}`
      : '';

  const headers: Record<string, string> = {};
  const address = clientAddress(req.headers);
  if (address) headers['X-Forwarded-For'] = address;

  const isMultipart = (req.headers.get('content-type') ?? '').includes('multipart/form-data');
  let res: Response;
  try {
    /* Body read inside the try: a caller that hung up mid-upload
       aborts it, and that is a dead request, not a server error. */
    const body =
      req.method === 'GET' || req.method === 'DELETE'
        ? undefined
        : isMultipart
          ? await req.formData()
          : await req.text();
    res = await apiWithAuth(`${apiPath}${query}`, {
      method: req.method,
      headers,
      body,
      signal: req.signal,
    });
  } catch {
    return NextResponse.json({ code: 'API_UNREACHABLE' }, { status: 502 });
  }
  if (path[0] === 'photos' && req.method === 'GET') {
    return new NextResponse(await res.arrayBuffer(), {
      status: res.status,
      headers: {
        'Content-Type': res.headers.get('content-type') ?? 'application/octet-stream',
        'Cache-Control': res.headers.get('cache-control') ?? 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; sandbox",
      },
    });
  }
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
  });
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(req: Request, ctx: Ctx) {
  return proxy(req, (await ctx.params).path);
}
export async function POST(req: Request, ctx: Ctx) {
  return proxy(req, (await ctx.params).path);
}
export async function DELETE(req: Request, ctx: Ctx) {
  return proxy(req, (await ctx.params).path);
}
