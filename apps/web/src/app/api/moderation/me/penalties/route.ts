import { NextResponse } from 'next/server';
import { apiWithAuth } from '@/lib/server-auth';

/**
 * The signed-in user's own penalties (GET /moderation/me/penalties on the
 * API), proxied same-origin so the session cookie stays HttpOnly and the
 * API address never has to be public — the same shape as the community and
 * part-offers handlers. Read-only and exact: this handler can reach nothing
 * else, and a signed-out caller gets the API's own 401, which the account
 * page turns into a sign-in prompt.
 */
export async function GET() {
  let res: Response;
  try {
    res = await apiWithAuth('/moderation/me/penalties');
  } catch {
    return NextResponse.json({ code: 'API_UNREACHABLE' }, { status: 502 });
  }
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
  });
}
