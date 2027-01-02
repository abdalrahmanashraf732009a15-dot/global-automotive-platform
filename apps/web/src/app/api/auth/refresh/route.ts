import { NextResponse } from 'next/server';
import { csrfOk, refreshSession } from '@/lib/server-auth';

/* The refresh cookie is scoped to /api/auth, so page and proxy requests
   never carry it: without this route the 15-minute access token could
   never be renewed and every session ended at first expiry despite a
   30-day refresh token. The client calls here before expiry; the cookie
   path itself is not widened. */
export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const ok = await refreshSession();
  return NextResponse.json(
    { ok },
    { status: ok ? 200 : 401, headers: { 'Cache-Control': 'no-store' } },
  );
}
