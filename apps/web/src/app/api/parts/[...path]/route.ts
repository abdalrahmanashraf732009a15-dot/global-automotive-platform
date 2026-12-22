import { NextResponse } from 'next/server';

/**
 * Read-only proxy for the parts catalogue.
 *
 * The browser cannot call the API directly (different origin), so it calls this
 * route and this route asks the API. GET only, so there is no CSRF surface, and
 * nothing is cached here: the API decides what a visitor may see, and this file
 * adds no rule of its own.
 */
async function proxy(req: Request, path: string[]) {
  const url = new URL(req.url);
  const base = process.env.API_URL ?? 'http://localhost:4000';
  const res = await fetch(`${base}/${path.join('/')}${url.search}`, {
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
