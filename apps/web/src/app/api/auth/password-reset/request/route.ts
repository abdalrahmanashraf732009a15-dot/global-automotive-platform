import { NextResponse } from 'next/server';
import { apiBase } from '@/lib/api-base';
import { csrfOk } from '@/lib/server-auth';
import { trustedSourceHeaders } from '@/lib/api-trusted-source';

const base = apiBase;

/**
 * Starts a password reset. The API's answer is a constant for every well-formed address,
 * and this route adds nothing to it: same status, same body. The only answer that differs
 * is a 400 for a body the API's validator refuses, which is about the address's shape and
 * not about an account.
 */
export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const body = await req.text();
  const res = await fetch(`${base()}/auth/password-reset/request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await trustedSourceHeaders(`${base()}/auth/password-reset/request`)),
    },
    body,
    cache: 'no-store',
  });
  if (res.status === 400) return NextResponse.json({ code: 'INVALID_ADDRESS' }, { status: 400 });
  if (!res.ok) return NextResponse.json({ code: 'RESET_UNAVAILABLE' }, { status: 502 });
  return NextResponse.json({ status: 'accepted' }, { status: 202 });
}
