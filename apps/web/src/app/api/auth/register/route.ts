import { NextResponse } from 'next/server';
import { apiBase } from '@/lib/api-base';
import { csrfOk } from '@/lib/server-auth';
import { trustedSourceHeaders } from '@/lib/api-trusted-source';

const base = apiBase;

/**
 * Sign-up, through the API (META-016 section 5, template 19).
 *
 * The web app has no account system of its own and this route adds none: it
 * forwards the body to `POST /auth/register`, and the API decides. When
 * `PUBLIC_REGISTRATION` is not `open` the API answers 403 REGISTRATION_CLOSED and
 * that is what a caller sees here - the closed state lives in one place, not in a
 * hidden button in front of it.
 */
export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const body = await req.text();
  const url = `${base()}/auth/register`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await trustedSourceHeaders(url)),
    },
    body,
    cache: 'no-store',
  });
  if (res.status === 201) return NextResponse.json({ ok: true }, { status: 201 });
  if (res.status === 409) return NextResponse.json({ code: 'ACCOUNT_EXISTS' }, { status: 409 });
  if (res.status === 403) return NextResponse.json({ code: 'REGISTRATION_CLOSED' }, { status: 403 });
  if (res.status === 400) return NextResponse.json({ code: 'INVALID' }, { status: 400 });
  return NextResponse.json({ code: 'REGISTER_FAILED' }, { status: 502 });
}
