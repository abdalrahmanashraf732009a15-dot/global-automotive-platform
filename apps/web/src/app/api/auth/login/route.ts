import { NextResponse } from 'next/server';
import { apiBase } from '@/lib/api-base';
import { csrfOk, parseRefreshFromSetCookie, setSessionCookies } from '@/lib/server-auth';
import { trustedSourceHeaders } from '@/lib/api-trusted-source';

const base = apiBase;

export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const body = await req.text();
  const res = await fetch(`${base()}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(await trustedSourceHeaders(`${base()}/auth/login`)),
    },
    body,
    cache: 'no-store',
  });
  if (!res.ok) return NextResponse.json({ code: 'LOGIN_FAILED' }, { status: res.status });
  const data = (await res.json()) as { access: string };
  const rt = parseRefreshFromSetCookie(res.headers.get('set-cookie'));
  if (!rt) return NextResponse.json({ code: 'NO_REFRESH_COOKIE' }, { status: 502 });
  await setSessionCookies(data.access, rt);
  return NextResponse.json({ ok: true });
}
