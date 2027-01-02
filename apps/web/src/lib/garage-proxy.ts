import { NextResponse } from 'next/server';
import { apiWithAuth, csrfOk } from '@/lib/server-auth';
import { closedSurfaceBody } from '@/lib/surface-flags';

/**
 * Shared same-origin proxy for the garage handlers: the session cookie stays
 * HttpOnly here, writes require X-Requested-With, and the API's own answer
 * (401 signed out, 403 FEATURE_CLOSED while the surface is closed, 404 for a
 * row that is not the caller's) is passed through unchanged.
 */
export async function garageProxy(req: Request, apiPath: string) {
  const closed = closedSurfaceBody('garage');
  if (closed) return NextResponse.json(closed, { status: 403 });
  if (req.method !== 'GET' && !csrfOk(req))
    return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  let res: Response;
  try {
    res = await apiWithAuth(apiPath, {
      method: req.method,
      body: req.method === 'GET' || req.method === 'DELETE' ? undefined : await req.text(),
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
