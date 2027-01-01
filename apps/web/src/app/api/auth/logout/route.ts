import { NextResponse } from 'next/server';
import { apiBase } from '@/lib/api-base';
import { clearSessionCookies, csrfOk } from '@/lib/server-auth';
import { authorizedApiFetch } from '@/lib/api-trusted-source';
import { cookies } from 'next/headers';
import { clientAddress } from '@/lib/client-ip';

const base = apiBase;

export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const jar = await cookies();
  const rt = jar.get('gap_rt')?.value;
  const address = clientAddress(req.headers);
  if (rt)
    await authorizedApiFetch(`${base()}/auth/logout`, {
      method: 'POST',
      headers: {
        ...(address ? { 'X-Forwarded-For': address } : {}),
        Cookie: `gap_rt=${encodeURIComponent(rt)}`,
      },
      cache: 'no-store',
    }).catch(() => {});
  await clearSessionCookies();
  return NextResponse.json({ ok: true });
}
