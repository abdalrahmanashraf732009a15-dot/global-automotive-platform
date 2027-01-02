import { NextResponse } from 'next/server';
import { apiBase } from '@/lib/api-base';
import { clientAddress } from '@/lib/client-ip';
import { csrfOk } from '@/lib/server-auth';
import { authorizedApiFetch } from '@/lib/api-trusted-source';
import { FEATURES } from '@/lib/features';

const base = apiBase;

/**
 * Server-side proxy for the public contact form. The browser posts to this origin, so
 * the API's address never has to be public and the API's own rate limit sees one
 * client address per visitor instead of the web server's.
 *
 * The visitor's address is forwarded as a single `x-forwarded-for` value (see
 * lib/client-ip.ts): the API keys its rate limit on the client, and without the header
 * every visitor would share the web server's bucket. The API only reads it when it is
 * configured with TRUST_PROXY_HOPS for the proxy in front of it; with the default 0 it
 * keys on the socket address, which is the same single bucket.
 *
 * Same CSRF rule as the other writing handlers: X-Requested-With, which a cross-site
 * form cannot set without a CORS preflight. The API's error body is passed through
 * unchanged, so a 400 or a 429 arrives with its code and its validation details.
 */
export async function POST(req: Request) {
  /* Mirror the page/API kill switch in the proxy itself: a closed contact
     surface must not forward just because the API env still has it open. */
  if (!FEATURES.CONTACT) return NextResponse.json({ code: 'FEATURE_CLOSED' }, { status: 404 });
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const body = await req.text();
  const address = clientAddress(req.headers);
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (address) headers['X-Forwarded-For'] = address;
  let res: Response;
  try {
    res = await authorizedApiFetch(`${base()}/contact`, {
      method: 'POST',
      headers,
      body,
      cache: 'no-store',
    });
  } catch {
    // The API is not answering: say so, rather than leaving the form silent.
    return NextResponse.json({ code: 'API_UNREACHABLE' }, { status: 502 });
  }
  const text = await res.text();
  return new NextResponse(text, {
    status: res.status,
    headers: { 'Content-Type': res.headers.get('content-type') ?? 'application/json' },
  });
}
