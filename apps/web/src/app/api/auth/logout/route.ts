import { NextResponse } from 'next/server';
import { apiBase } from '@/lib/api-base';
import { clearSessionCookies, csrfOk } from '@/lib/server-auth';
import { trustedSourceHeaders } from '@/lib/api-trusted-source';
import { cookies } from 'next/headers';

const base = apiBase;

export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const jar = await cookies();
  const rt = jar.get('gap_rt')?.value;
  if (rt)
    await fetch(`${base()}/auth/logout`, {
      method: 'POST',
      headers: {
        Cookie: `gap_rt=${encodeURIComponent(rt)}`,
        ...(await trustedSourceHeaders(`${base()}/auth/logout`)),
      },
      cache: 'no-store',
    }).catch(() => {});
  await clearSessionCookies();
  return NextResponse.json({ ok: true });
}
