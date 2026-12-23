import { NextResponse } from 'next/server';
import { apiBase } from '@/lib/api-base';
import { partsProxyUrl } from '@/lib/parts-proxy-url';

/**
 * Read-only proxy for the parts catalogue.
 *
 * The browser cannot call the API directly (different origin), so it calls this
 * route and this route asks the API. GET only, so there is no CSRF surface, and
 * nothing is cached here: the API decides what a visitor may see, and this file
 * adds no rule of its own.
 *
 * The address comes from `apiBase()`, not from `API_URL` on its own: the API's
 * client surface lives under `/api/v1`, and a proxy that skipped the version asked
 * a path the API does not serve. That is what made the two parts pages answer 500
 * while the API itself was healthy.
 */
async function proxy(req: Request, path: string[]) {
  const url = new URL(req.url);
  const res = await fetch(partsProxyUrl(path, url.search, apiBase()), {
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
