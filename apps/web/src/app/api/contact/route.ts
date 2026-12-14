import { NextResponse } from 'next/server';
import { csrfOk } from '@/lib/server-auth';

const base = () => process.env.API_URL ?? 'http://localhost:4000';

/**
 * Server-side proxy for the public contact form. The browser posts to this origin, so
 * the API's address never has to be public and the API's own rate limit sees one
 * client address per visitor instead of the web server's.
 *
 * Same CSRF rule as the other writing handlers: X-Requested-With, which a cross-site
 * form cannot set without a CORS preflight. The API's error body is passed through
 * unchanged, so a 400 or a 429 arrives with its code and its validation details.
 */
export async function POST(req: Request) {
  if (!csrfOk(req)) return NextResponse.json({ code: 'CSRF' }, { status: 403 });
  const body = await req.text();
  let res: Response;
  try {
    res = await fetch(`${base()}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
