import { NextResponse } from 'next/server';
import { apiWithAuth } from '@/lib/server-auth';

/**
 * Proxy for Phase K measurement.
 *
 * POST is the collector's ingest path. It forwards the body unchanged and never
 * reads anything back, so the API stays the only writer and the browser keeps talking
 * to its own origin. No CSRF header is required here, unlike the auth routes: this
 * route carries no session, changes nothing a visitor owns, and `sendBeacon` cannot
 * set a custom header. The API's closed vocabulary and rate limit are what bound it.
 *
 * GET is the admin report, and it does go through the session helper so an admin's
 * access token is attached and refreshed the same way as the other admin proxies.
 */
const base = () => process.env.API_URL ?? 'http://localhost:4000';
const MAX_BODY_BYTES = 32_768;

type Ctx = { params: Promise<{ path: string[] }> };

export async function POST(req: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  const body = await req.text();
  if (body.length > MAX_BODY_BYTES) {
    return NextResponse.json({ code: 'ANALYTICS_BODY_TOO_LARGE' }, { status: 413 });
  }
  const res = await fetch(`${base()}/analytics/${path.join('/')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    cache: 'no-store',
  });
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
  });
}

export async function GET(req: Request, ctx: Ctx) {
  const { path } = await ctx.params;
  const url = new URL(req.url);
  const res = await apiWithAuth(`/analytics/${path.join('/')}${url.search}`);
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
  });
}
