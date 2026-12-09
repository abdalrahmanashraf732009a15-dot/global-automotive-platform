import { NextResponse } from 'next/server';
import { csrfOk } from '@/lib/server-auth';

const base = () => process.env.API_URL ?? 'http://localhost:4000';

/**
 * Forwards a reset request. The API answers the same for an address with an account and one
 * without, and this route keeps that answer: the page cannot be used to find out who has an
 * account, and a 400 here only ever means the address is malformed.
 */
export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const body = await req.text();
  const res = await fetch(`${base()}/auth/password-reset/request`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    cache: 'no-store',
  });
  if (!res.ok) return NextResponse.json({ code: 'RESET_REQUEST_FAILED' }, { status: res.status });
  return NextResponse.json({ ok: true });
}
