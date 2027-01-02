import { NextResponse } from 'next/server';
import { apiBase } from '@/lib/api-base';
import { csrfOk, parseRefreshFromSetCookie, setSessionCookies } from '@/lib/server-auth';
import { authorizedApiFetch } from '@/lib/api-trusted-source';
import { clientAddress } from '@/lib/client-ip';

const base = apiBase;

export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const body = await req.text();
  /* Forward the visitor's address like contact does: the API keys its login
     limit on the client IP, and without this header every visitor shares the
     web server's bucket, so ten attempts a minute from anyone lock login for
     everyone. */
  const address = clientAddress(req.headers);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (address) headers['X-Forwarded-For'] = address;
  const res = await authorizedApiFetch(`${base()}/auth/login`, {
    method: 'POST',
    headers,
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
