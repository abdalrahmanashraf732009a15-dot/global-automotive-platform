import { NextResponse } from 'next/server';
import { safeProxyPath } from '@/lib/proxy-path';
import { apiWithAuth } from '@/lib/server-auth';

/**
 * Read-only proxy for the studio data the page fetches after it has mounted.
 *
 * The studio route reads ?model= in the browser instead of on the server, so that the
 * page itself stays prerendered and its metadata lands in <head> (see the comment in
 * app/[locale]/studio/page.tsx). The browser still cannot talk to the API directly: the
 * API lives on another origin and the session cookie is scoped to this one. This handler
 * forwards the visitor's own session, exactly as the admin proxy does, and only ever
 * issues GETs, so there is no CSRF surface.
 */
async function proxy(req: Request, path: string[]) {
  const safe = safeProxyPath(path);
  if (safe === null) return NextResponse.json({ code: 'BAD_PROXY_PATH' }, { status: 400 });
  const url = new URL(req.url);
  const res = await apiWithAuth(`/studio/${safe}${url.search}`);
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
