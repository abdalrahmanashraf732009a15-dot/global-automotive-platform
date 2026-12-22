import { NextResponse } from 'next/server';
import { apiBase } from '@/lib/api-base';

/**
 * Read-only proxy for the parts catalogue.
 *
 * The browser cannot call the API directly (different origin), so it calls this
 * route and this route asks the API. GET only, so there is no CSRF surface, and
 * nothing is cached here: the API decides what a visitor may see, and this file
 * adds no rule of its own.
 *
 * The API is versioned (`/api/v1`), and `apiBase()` is the one place that knows the
 * version. This route used to build the origin itself, so every parts read went to
 * `/<path>` on the API origin, a path the API does not serve; the studio and builds
 * proxies next door already go through the same helper.
 */
async function proxy(req: Request, path: string[]) {
  const url = new URL(req.url);
  const res = await fetch(`${apiBase()}/${path.join('/')}${url.search}`, {
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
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
