import { NextResponse } from 'next/server';
import { apiWithAuth, csrfOk } from '@/lib/server-auth';
import { closedSurfaceBody } from '@/lib/surface-flags';

/**
 * Authenticated proxy for dealer writes (dealer profile, create/submit/
 * confirm/sold an offer, deleting an uploaded part photo). The session cookie stays HttpOnly on this origin;
 * the API decides who may write. Writes require X-Requested-With, which a
 * cross-site form cannot set without a CORS preflight.
 *
 * Path mapping: /api/part-offers/dealer -> API /part-dealers/me;
 * /api/part-offers/offer -> API /part-offers; /api/part-offers/offer/:id/:action
 * -> API /part-offers/:id/:action.
 */
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OFFER_ACTIONS = new Set(['submit', 'confirm-availability', 'sold', 'report']);

/** Only the part-offer routes the web app actually uses, by explicit shape. */
function apiPathFor(method: string, path: string[]): string | null {
  if (path.length === 1 && path[0] === 'dealer' && method === 'POST') return '/part-dealers/me';
  if (path.length === 1 && path[0] === 'my-offers' && method === 'GET')
    return '/part-dealers/me/offers';
  if (path.length === 1 && path[0] === 'offer' && method === 'POST') return '/part-offers';
  if (
    path.length === 3 &&
    path[0] === 'offer' &&
    UUID.test(path[1]) &&
    OFFER_ACTIONS.has(path[2]) &&
    method === 'POST'
  )
    return `/part-offers/${path[1]}/${path[2]}`;
  if (path.length === 2 && path[0] === 'photos' && path[1] === 'upload' && method === 'POST')
    return '/part-offers/photos/upload';
  if (
    path.length === 4 &&
    path[0] === 'photos' &&
    path[1] === 'parts' &&
    /^[\w-]+$/.test(path[2]) &&
    /^[\w.-]+\.(jpg|png|webp)$/.test(path[3]) &&
    (method === 'GET' || method === 'DELETE')
  )
    return `/part-offers/photos/parts/${path[2]}/${path[3]}`;
  return null;
}

async function proxy(req: Request, path: string[]) {
  /* Part-photo upload is branch-review only (temporary local disk is not
     durable storage): refuse at the web origin before any API call while
     closed. External photo URLs in offer creation are unaffected; reading
     and deleting existing photos stay open for supervision. */
  if (req.method === 'POST' && path[0] === 'photos' && path[1] === 'upload') {
    const closed = closedSurfaceBody('partPhotoUpload');
    if (closed) return NextResponse.json(closed, { status: 403 });
  }
  if (req.method !== 'GET' && !csrfOk(req))
    return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const apiPath = apiPathFor(req.method, path);
  if (!apiPath) return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404 });
  const isMultipart = (req.headers.get('content-type') ?? '').includes('multipart/form-data');
  const body =
    req.method === 'GET' || req.method === 'DELETE'
      ? undefined
      : isMultipart
        ? await req.formData()
        : await req.text();
  let res: Response;
  try {
    res = await apiWithAuth(apiPath, { method: req.method, body });
  } catch {
    return NextResponse.json({ code: 'API_UNREACHABLE' }, { status: 502 });
  }
  /* An uploaded part photo is binary: returning it through res.text() would
     corrupt the image (including in moderation/review). Mirror the community
     proxy's photo branch. */
  if (req.method === 'GET' && path[0] === 'photos') {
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

/** DELETE /api/part-offers/photos/parts/:dealer/:name — delete an uploaded
 *  part photo file (owner or admin; the API decides). */
export async function DELETE(req: Request, ctx: Ctx) {
  return proxy(req, (await ctx.params).path);
}
