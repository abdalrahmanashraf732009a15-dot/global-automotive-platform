import { NextResponse } from 'next/server';
import { clearSessionCookies, csrfOk } from '@/lib/server-auth';
import { cookies } from 'next/headers';

const base = () => process.env.API_URL ?? 'http://localhost:4000';

export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const jar = await cookies();
  const rt = jar.get('gap_rt')?.value;
  if (rt)
    await fetch(`${base()}/auth/logout`, {
      method: 'POST',
      headers: { Cookie: `gap_rt=${encodeURIComponent(rt)}` },
      cache: 'no-store',
    }).catch(() => {});
  await clearSessionCookies();
  return NextResponse.json({ ok: true });
}
