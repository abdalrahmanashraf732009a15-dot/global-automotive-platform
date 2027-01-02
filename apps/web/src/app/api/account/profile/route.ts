import { NextResponse } from 'next/server';
import { apiWithAuth, csrfOk } from '@/lib/server-auth';
import { closedSurfaceBody } from '@/lib/surface-flags';

/**
 * The signed-in user's own profile (GET/PATCH /users/me/profile on the API),
 * proxied same-origin so the session cookie stays HttpOnly — the same shape
 * as the penalties handler. The API gates the surface by flag and answers
 * 403 FEATURE_CLOSED while it is closed; that answer is passed through, not
 * softened into a fake profile.
 */
async function proxy(req: Request) {
  const closed = closedSurfaceBody('account');
  if (closed) return NextResponse.json(closed, { status: 403 });
  if (req.method !== 'GET' && !csrfOk(req))
    return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  let res: Response;
  try {
    res = await apiWithAuth('/users/me/profile', {
      method: req.method,
      body: req.method === 'GET' ? undefined : await req.text(),
      signal: req.signal,
    });
  } catch {
    return NextResponse.json({ code: 'API_UNREACHABLE' }, { status: 502 });
  }
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
  });
}

export async function GET(req: Request) {
  return proxy(req);
}

export async function PATCH(req: Request) {
  return proxy(req);
}
