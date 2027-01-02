import { NextResponse } from 'next/server';
import { safeProxyPath } from '@/lib/proxy-path';
import { apiWithAuth, csrfOk } from '@/lib/server-auth';

/**
 * Server-side proxy for the admin API: the browser never sees the access token.
 * Non-GET calls require the X-Requested-With header (CSRF, see docs/web-auth.md).
 */
async function proxy(req: Request, path: string[], method: string) {
  if (method !== 'GET' && !csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const safe = safeProxyPath(path);
  if (safe === null) return NextResponse.json({ code: 'BAD_PROXY_PATH' }, { status: 400 });
  const url = new URL(req.url);
  const body = method === 'GET' ? undefined : await req.text();
  const res = await apiWithAuth(`/admin/${safe}${url.search}`, { method, body });
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
  });
}

type Ctx = { params: Promise<{ path: string[] }> };

export async function GET(req: Request, ctx: Ctx) {
  return proxy(req, (await ctx.params).path, 'GET');
}
export async function POST(req: Request, ctx: Ctx) {
  return proxy(req, (await ctx.params).path, 'POST');
}
export async function PATCH(req: Request, ctx: Ctx) {
  return proxy(req, (await ctx.params).path, 'PATCH');
}
