import { NextResponse } from 'next/server';
import { csrfOk } from '@/lib/server-auth';

const base = () => process.env.API_URL ?? 'http://localhost:4000';

/** Spends the link. The API answers 204 and revokes every session of the account. */
export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const body = await req.text();
  const res = await fetch(`${base()}/auth/password-reset/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    cache: 'no-store',
  });
  if (!res.ok) return NextResponse.json({ code: 'RESET_TOKEN_INVALID' }, { status: res.status });
  return NextResponse.json({ ok: true });
}
