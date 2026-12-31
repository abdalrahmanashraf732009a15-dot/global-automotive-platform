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
  let apiPath: string;
  if (path[0] === 'dealer') apiPath = '/part-dealers/me';
  else if (path[0] === 'my-offers') apiPath = '/part-dealers/me/offers';
  else if (path[0] === 'photos') apiPath = `/part-offers/photos/${path.slice(1).join('/')}`;
  else if (path[0] === 'offer')
    apiPath = `/part-offers${path.length > 1 ? `/${path.slice(1).join('/')}` : ''}`;
  else return NextResponse.json({ code: 'NOT_FOUND' }, { status: 404 });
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
