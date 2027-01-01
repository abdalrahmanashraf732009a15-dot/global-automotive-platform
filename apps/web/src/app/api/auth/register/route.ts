import { NextResponse } from 'next/server';
import { apiBase } from '@/lib/api-base';
import { csrfOk, parseRefreshFromSetCookie, setSessionCookies } from '@/lib/server-auth';
import { authorizedApiFetch } from '@/lib/api-trusted-source';
import { publicRegistrationOpen } from '@/lib/surface-flags';
import { clientAddress } from '@/lib/client-ip';

const base = apiBase;

/**
 * Public sign-up proxy, mirroring /api/auth/login: the API decides whether
 * registration is open (PUBLIC_REGISTRATION) and creates the account; the
 * session cookies are set here so tokens never reach page JavaScript.
 * The API's error code is passed through so the form can say the true thing
 * (closed, email taken, invalid) instead of one generic failure. This proxy
 * also applies the same production lock before calling the API, so a
 * mismatched API environment cannot open registration on the public site.
 */
export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  if (!publicRegistrationOpen()) {
    return NextResponse.json({ code: 'REGISTRATION_CLOSED' }, { status: 403 });
  }
  const body = await req.text();
  const address = clientAddress(req.headers);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (address) headers['X-Forwarded-For'] = address;
  let res: Response;
  try {
    res = await authorizedApiFetch(`${base()}/auth/register`, {
      method: 'POST',
      headers,
      body,
      cache: 'no-store',
    });
  } catch {
    return NextResponse.json({ code: 'API_UNREACHABLE' }, { status: 502 });
  }
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { code?: string };
    return NextResponse.json({ code: data.code ?? 'REGISTER_FAILED' }, { status: res.status });
  }
  const data = (await res.json()) as { access: string };
  const rt = parseRefreshFromSetCookie(res.headers.get('set-cookie'));
  if (!rt) return NextResponse.json({ code: 'NO_REFRESH_COOKIE' }, { status: 502 });
  await setSessionCookies(data.access, rt);
  return NextResponse.json({ ok: true });
}
