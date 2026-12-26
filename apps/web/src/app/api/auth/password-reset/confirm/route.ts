import { NextResponse } from 'next/server';
import { apiBase } from '@/lib/api-base';
import { csrfOk } from '@/lib/server-auth';
import { trustedSourceHeaders } from '@/lib/api-trusted-source';

const base = apiBase;

/**
 * Spends a reset link. A 400 from the API is passed on as one code, whichever reason the
 * API had: an unknown, spent and expired link are the same answer there, and this route
 * must not invent a difference the server refused to make.
 */
export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const body = await req.text();
  const res = await fetch(`${base()}/auth/password-reset/confirm`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await trustedSourceHeaders(`${base()}/auth/password-reset/confirm`)),
    },
    body,
    cache: 'no-store',
  });
  if (res.status === 204) return new NextResponse(null, { status: 204 });
  if (res.status === 400) return NextResponse.json({ code: 'RESET_TOKEN_INVALID' }, { status: 400 });
  return NextResponse.json({ code: 'RESET_UNAVAILABLE' }, { status: 502 });
}
