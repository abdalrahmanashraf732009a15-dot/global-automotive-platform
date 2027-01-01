import { NextResponse } from 'next/server';
import { safeProxyPath } from '@/lib/proxy-path';
import { apiWithAuth } from '@/lib/server-auth';
import { closedSurfaceBody } from '@/lib/surface-flags';

/**
 * Read-only proxy for the build comparison the compare page fetches after it has
 * mounted, for the same reason as the studio proxy next door: the page stays
 * prerendered, so the two build ids have to be read in the browser, and the API is on
 * another origin with the session cookie scoped to this one. GET only, so there is no
 * CSRF surface; the API decides who may read both builds.
 */
async function proxy(req: Request, path: string[]) {
  const closed = closedSurfaceBody('garage');
  if (closed) return NextResponse.json(closed, { status: 403 });
  const safe = safeProxyPath(path);
  if (safe === null) return NextResponse.json({ code: 'BAD_PROXY_PATH' }, { status: 400 });
  const url = new URL(req.url);
  const res = await apiWithAuth(`/builds/${safe}${url.search}`);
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
