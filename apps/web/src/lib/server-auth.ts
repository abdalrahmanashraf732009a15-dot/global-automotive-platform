import { cookies, headers } from 'next/headers';
import { clientAddress } from './client-ip';
import { apiBase } from './api-base';
import { apiRequestPolicy, trustedSourceHeaders } from './api-trusted-source';
import { isProductionDeployment } from './surface-flags';

/**
 * Web-side session handling (Stage 03, J5).
 * - The access token lives in an HttpOnly cookie (gap_access, path=/). It never
 *   reaches JavaScript, so XSS cannot steal it and nothing uses localStorage.
 * - The refresh token lives in a separate HttpOnly cookie (gap_rt, path=/api/auth)
 *   so it is only ever sent to our own auth route handlers, mirroring the API's
 *   /auth scoping.
 * - State-changing route handlers require the X-Requested-With header
 *   (cross-site forms cannot set custom headers without a CORS preflight) and the
 *   cookies are SameSite=Lax. See docs/web-auth.md.
 */
export const ACCESS_COOKIE = 'gap_access';
export const REFRESH_COOKIE_WEB = 'gap_rt';
export const CSRF_HEADER = 'x-requested-with';

const base = apiBase;
// COOKIE_SECURE wins when set (CI and local http runs set it to "false"), exactly as the
// API reads it. Without this the web app marked the session cookies Secure whenever it ran
// a production build, even over http, and a browser that refuses to send a Secure cookie on
// a plain-http origin (WebKit does; Chromium treats localhost as trustworthy) then never
// presents the session, so the login bounces back to the login page.
const secure = () =>
  isProductionDeployment(process.env)
    ? true
    : process.env.COOKIE_SECURE !== undefined
      ? process.env.COOKIE_SECURE !== 'false'
      : (process.env.NODE_ENV ?? '').trim().toLowerCase() === 'production';

export async function setSessionCookies(access: string, refresh: string | null) {
  const jar = await cookies();
  jar.set(ACCESS_COOKIE, access, {
    httpOnly: true,
    sameSite: 'lax',
    secure: secure(),
    path: '/',
    maxAge: 60 * 60 * 24, // access token itself expires sooner; cookie outlives it so refresh can run
  });
  if (refresh !== null)
    jar.set(REFRESH_COOKIE_WEB, refresh, {
      httpOnly: true,
      sameSite: 'lax',
      secure: secure(),
      path: '/api/auth',
      maxAge: 60 * 60 * 24 * 30,
    });
}

export async function clearSessionCookies() {
  const jar = await cookies();
  jar.delete({ name: ACCESS_COOKIE, path: '/' });
  jar.delete({ name: REFRESH_COOKIE_WEB, path: '/api/auth' });
}

export function parseRefreshFromSetCookie(setCookie: string | null): string | null {
  if (!setCookie) return null;
  const m = /(?:^|,\s*)gap_rt=([^;]*)/.exec(setCookie);
  return m ? decodeURIComponent(m[1]) : null;
}

/** Rotate via the API's /auth/refresh using the stored refresh cookie. Returns true on success. */
export async function refreshSession(): Promise<boolean> {
  const jar = await cookies();
  const rt = jar.get(REFRESH_COOKIE_WEB)?.value;
  if (!rt) return false;
  const refreshUrl = `${base()}/auth/refresh`;
  /* Same per-visitor forwarding as login: without it every refresh shares the
     web server's rate-limit bucket. Outside a request scope headers() throws;
     then no address is forwarded, which is the previous behaviour. */
  let address: string | null = null;
  try {
    address = clientAddress(await headers());
  } catch {
    address = null;
  }
  let res: Response;
  try {
    res = await fetch(refreshUrl, {
      method: 'POST',
      headers: {
        ...(address ? { 'X-Forwarded-For': address } : {}),
        Cookie: `gap_rt=${encodeURIComponent(rt)}`,
        ...(await trustedSourceHeaders(refreshUrl)),
      },
      ...apiRequestPolicy(process.env),
      cache: 'no-store',
    });
  } catch {
    return false;
  }
  if (!res.ok) return false;
  const body = (await res.json()) as { access?: string };
  if (!body.access) return false;
  const newRt = parseRefreshFromSetCookie(res.headers.get('set-cookie'));
  if (!newRt) return false;
  await setSessionCookies(body.access, newRt);
  return true;
}

export async function getAccessToken(): Promise<string | null> {
  const jar = await cookies();
  return jar.get(ACCESS_COOKIE)?.value ?? null;
}

/**
 * Authenticated call to the API from the web server. On 401 it refreshes once
 * (rotating both cookies) and retries once.
 */
export async function apiWithAuth(path: string, init: RequestInit = {}): Promise<Response> {
  const call = async () => {
    const token = await getAccessToken();
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    /* FormData must keep fetch's generated multipart boundary; an explicit
       JSON content type here breaks every proxied photo upload even when
       the upload surface is open for branch review. */
    if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type'))
      headers.set('Content-Type', 'application/json');
    const url = `${base()}${path}`;
    for (const [name, value] of Object.entries(await trustedSourceHeaders(url)))
      headers.set(name, value);
    return fetch(url, { ...init, headers, ...apiRequestPolicy(process.env), cache: 'no-store' });
  };
  try {
    let res = await call();
    /* A caller that already hung up (its signal aborted) must not be
       retried under a refreshed session: the write it asked for is
       cancelled, and re-issuing it after the refresh would land a
       mutation nobody is waiting for under whoever holds the session
       now. The signal is never passed to the refresh itself — rotating
       the session is not the caller's to cancel mid-flight. */
    if (res.status === 401 && !init.signal?.aborted && (await refreshSession())) {
      if (!init.signal?.aborted) res = await call();
    }
    return res;
  } catch {
    return Response.json({ message: 'API unavailable' }, { status: 502 });
  }
}

export function csrfOk(req: Request): boolean {
  return req.headers.get(CSRF_HEADER) === 'XMLHttpRequest';
}
