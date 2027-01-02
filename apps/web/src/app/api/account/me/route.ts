import { NextResponse } from 'next/server';
import { apiWithAuth } from '@/lib/server-auth';

/**
 * Who the session belongs to, and nothing else: GET /users/me on the API
 * proxied same-origin (session cookie stays HttpOnly), narrowed to the
 * caller's own id. The community composer uses it to prove which account
 * a stored draft belongs to before restoring it; email, roles and locale
 * never reach page JavaScript through here.
 *
 * Deliberately not behind the account surface flag: /users/me itself is
 * not gated on the API (only the profile surface is), and the community
 * draft it protects is written while that surface is closed — gating
 * this would seal every draft in production instead of binding it to
 * its owner. A signed-out call passes the API's 401 through, which the
 * composer reads as "no proven owner: keep the draft sealed".
 */
export async function GET(req: Request) {
  let res: Response;
  try {
    res = await apiWithAuth('/users/me', { signal: req.signal });
  } catch {
    return NextResponse.json({ code: 'API_UNREACHABLE' }, { status: 502 });
  }
  if (!res.ok) {
    return NextResponse.json(
      { code: res.status === 401 ? 'UNAUTHENTICATED' : 'API_ERROR' },
      { status: res.status, headers: { 'Cache-Control': 'no-store' } },
    );
  }
  const data = (await res.json().catch(() => null)) as { id?: unknown } | null;
  if (!data || typeof data.id !== 'string' || !data.id)
    return NextResponse.json({ code: 'API_UNREACHABLE' }, { status: 502 });
  return NextResponse.json({ id: data.id }, { headers: { 'Cache-Control': 'no-store' } });
}
