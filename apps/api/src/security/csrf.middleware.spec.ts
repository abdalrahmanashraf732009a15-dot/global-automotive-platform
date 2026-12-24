import type { NextFunction, Request, Response } from 'express';
import { REFRESH_COOKIE } from '../auth/auth.controller';
import { AppConfig } from '../config/env';
import {
  COOKIE_AUTH_COOKIES,
  CSRF_COOKIE,
  CSRF_COOKIE_MAX_AGE_MS,
  CSRF_HEADER,
  CsrfMiddleware,
  csrfKeyFromSecret,
  originOfReferer,
  readCookie,
  signCsrfToken,
  verifyCsrfToken,
} from './csrf.middleware';

const SECRET = 'y'.repeat(40);
const KEY = Buffer.from('test-key');

function cfg(over: Partial<AppConfig> = {}): AppConfig {
  return {
    securityRateLimitPerMinute: 100,
    webOrigins: ['http://localhost:3000'],
    jwtAccessSecret: SECRET,
    cookieSecure: true,
    logLevel: 'silent',
    ...over,
  } as AppConfig;
}

function fakeRes() {
  const headers: Record<string, string> = {};
  const state = {
    status: 0,
    body: undefined as unknown,
    cookies: [] as { name: string; value: string; opts: Record<string, unknown> }[],
  };
  const res = {
    headersSent: false,
    setHeader: (k: string, v: string): void => {
      headers[k.toLowerCase()] = String(v);
    },
    status: (n: number): unknown => {
      state.status = n;
      return res;
    },
    json: (b: unknown): unknown => {
      state.body = b;
      return res;
    },
    cookie: (name: string, value: string, opts: Record<string, unknown>): unknown => {
      state.cookies.push({ name, value, opts });
      return res;
    },
  };
  return { res: res as unknown as Response, headers, state };
}

function req(over: { method?: string; headers?: Record<string, string>; cookies?: string } = {}) {
  const headers: Record<string, string> = { ...(over.headers ?? {}) };
  if (over.cookies) headers.cookie = over.cookies;
  return {
    method: over.method ?? 'POST',
    headers,
    path: '/auth/refresh',
    id: 'r-1',
  } as unknown as Request;
}

function run(mw: CsrfMiddleware, request: Request) {
  const { res, headers, state } = fakeRes();
  let nextCalled = false;
  const next: NextFunction = () => {
    nextCalled = true;
  };
  mw.use(request, res, next);
  return { headers, state, next: nextCalled };
}

describe('CSRF token', () => {
  it('signs and verifies a token, and refuses a tampered one', () => {
    const token = signCsrfToken(KEY);
    expect(token).toContain('.');
    expect(verifyCsrfToken(KEY, token)).toBe(true);
    expect(verifyCsrfToken(KEY, `${token}x`)).toBe(false);
    expect(verifyCsrfToken(KEY, token.split('.')[0])).toBe(false);
    expect(verifyCsrfToken(KEY, undefined)).toBe(false);
    expect(verifyCsrfToken(Buffer.from('other-key'), token)).toBe(false);
  });

  it('keeps the auth cookie name in step with the refresh cookie the API sets', () => {
    expect(COOKIE_AUTH_COOKIES).toContain(REFRESH_COOKIE);
  });

  it('reads a cookie from the raw header without cookie-parser', () => {
    const r = req({ cookies: `gap_rt=abc; ${CSRF_COOKIE}=tok` });
    expect(readCookie(r, 'gap_rt')).toBe('abc');
    expect(readCookie(r, CSRF_COOKIE)).toBe('tok');
    expect(readCookie(r, 'missing')).toBeUndefined();
    expect(readCookie({ headers: {} } as Request, 'gap_rt')).toBeUndefined();
    expect(
      readCookie({ headers: { cookie: 'gap_rt=' } } as unknown as Request, 'gap_rt'),
    ).toBeUndefined();
    expect(
      readCookie({ headers: { cookie: 'noequals' } } as unknown as Request, 'gap_rt'),
    ).toBeUndefined();
  });

  it('takes the origin out of a Referer, and refuses a broken one', () => {
    expect(originOfReferer('http://localhost:3000/auth/login?x=1')).toBe('http://localhost:3000');
    expect(originOfReferer('not a url')).toBeNull();
    expect(originOfReferer(undefined)).toBeNull();
  });
});

describe('CsrfMiddleware', () => {
  const mw = new CsrfMiddleware(cfg());

  it('issues a readable, signed token cookie when the client has none', () => {
    const r = run(mw, req({ method: 'GET' }));
    expect(r.next).toBe(true);
    expect(r.state.cookies).toHaveLength(1);
    const [cookie] = r.state.cookies;
    expect(cookie.name).toBe(CSRF_COOKIE);
    expect(cookie.opts).toMatchObject({ httpOnly: false, sameSite: 'lax', path: '/' });
    expect(cookie.opts.maxAge).toBe(CSRF_COOKIE_MAX_AGE_MS);
    expect(r.headers[CSRF_HEADER]).toBe(cookie.value);
    expect(verifyCsrfToken(csrfKeyFromSecret(SECRET), cookie.value)).toBe(true);
  });

  it('keeps an existing valid token instead of minting a new one', () => {
    const minted = run(mw, req({ method: 'GET' }));
    const token = minted.headers[CSRF_HEADER];
    const again = run(mw, req({ method: 'GET', cookies: `${CSRF_COOKIE}=${token}` }));
    expect(again.state.cookies).toHaveLength(0);
    expect(again.headers[CSRF_HEADER]).toBe(token);
  });

  it('replaces a tampered token cookie', () => {
    const r = run(mw, req({ method: 'GET', cookies: `${CSRF_COOKIE}=forged.sig` }));
    expect(r.state.cookies).toHaveLength(1);
    expect(r.state.cookies[0].value).not.toBe('forged.sig');
  });

  it('lets a request without cookie auth through (bearer tokens are not CSRF-able)', () => {
    const r = run(mw, req({ headers: { origin: 'https://evil.example' } }));
    expect(r.next).toBe(true);
    expect(r.state.status).toBe(0);
  });

  it('lets a non-browser client through: no Origin, no Sec-Fetch-Site, no Referer', () => {
    const r = run(mw, req({ cookies: `${REFRESH_COOKIE}=rt` }));
    expect(r.next).toBe(true);
  });

  it('refuses a cookie-authenticated write from a cross-site origin', () => {
    const r = run(
      mw,
      req({ cookies: `${REFRESH_COOKIE}=rt`, headers: { origin: 'https://evil.example' } }),
    );
    expect(r.next).toBe(false);
    expect(r.state.status).toBe(403);
    expect(r.state.body).toMatchObject({ code: 'CSRF_ORIGIN_REJECTED', requestId: 'r-1' });
  });

  it('refuses a same-site but non-allowlisted origin', () => {
    const r = run(
      mw,
      req({ cookies: `${REFRESH_COOKIE}=rt`, headers: { origin: 'https://admin.example' } }),
    );
    expect(r.state.body).toMatchObject({ code: 'CSRF_ORIGIN_REJECTED' });
  });

  it('refuses a cookie-authenticated write with no token, even from the allowed origin', () => {
    const r = run(
      mw,
      req({ cookies: `${REFRESH_COOKIE}=rt`, headers: { origin: 'http://localhost:3000' } }),
    );
    expect(r.next).toBe(false);
    expect(r.state.body).toMatchObject({ code: 'CSRF_TOKEN_MISSING' });
  });

  it('refuses a header token that does not match the cookie', () => {
    const minted = run(mw, req({ method: 'GET' }));
    const token = minted.headers[CSRF_HEADER];
    const r = run(
      mw,
      req({
        cookies: `${REFRESH_COOKIE}=rt; ${CSRF_COOKIE}=${token}`,
        headers: { origin: 'http://localhost:3000', [CSRF_HEADER]: `${token}x` },
      }),
    );
    expect(r.next).toBe(false);
    expect(r.state.body).toMatchObject({ code: 'CSRF_TOKEN_MISMATCH' });
  });

  it('refuses a forged token cookie even when the header echoes it', () => {
    const r = run(
      mw,
      req({
        cookies: `${REFRESH_COOKIE}=rt; ${CSRF_COOKIE}=forged.sig`,
        headers: { origin: 'http://localhost:3000', [CSRF_HEADER]: 'forged.sig' },
      }),
    );
    expect(r.next).toBe(false);
    expect(r.state.body).toMatchObject({ code: 'CSRF_TOKEN_INVALID' });
  });

  it('accepts a matching, signed token from the allowed origin', () => {
    const minted = run(mw, req({ method: 'GET' }));
    const token = minted.headers[CSRF_HEADER];
    const r = run(
      mw,
      req({
        cookies: `${REFRESH_COOKIE}=rt; ${CSRF_COOKIE}=${token}`,
        headers: { origin: 'http://localhost:3000', [CSRF_HEADER]: token },
      }),
    );
    expect(r.next).toBe(true);
    expect(r.state.status).toBe(0);
  });

  it('accepts Sec-Fetch-Site same-origin when Origin is absent', () => {
    const minted = run(mw, req({ method: 'GET' }));
    const token = minted.headers[CSRF_HEADER];
    const ok = run(
      mw,
      req({
        cookies: `${REFRESH_COOKIE}=rt; ${CSRF_COOKIE}=${token}`,
        headers: { 'sec-fetch-site': 'same-origin', [CSRF_HEADER]: token },
      }),
    );
    expect(ok.next).toBe(true);
    const bad = run(
      mw,
      req({
        cookies: `${REFRESH_COOKIE}=rt; ${CSRF_COOKIE}=${token}`,
        headers: { 'sec-fetch-site': 'cross-site', [CSRF_HEADER]: token },
      }),
    );
    expect(bad.state.body).toMatchObject({ code: 'CSRF_ORIGIN_REJECTED' });
  });

  it('falls back to the Referer origin when neither Origin nor Sec-Fetch-Site is present', () => {
    const minted = run(mw, req({ method: 'GET' }));
    const token = minted.headers[CSRF_HEADER];
    const good = run(
      mw,
      req({
        cookies: `${REFRESH_COOKIE}=rt; ${CSRF_COOKIE}=${token}`,
        headers: { referer: 'http://localhost:3000/settings', [CSRF_HEADER]: token },
      }),
    );
    expect(good.next).toBe(true);
    const bad = run(
      mw,
      req({
        cookies: `${REFRESH_COOKIE}=rt; ${CSRF_COOKIE}=${token}`,
        headers: { referer: 'https://evil.example/x', [CSRF_HEADER]: token },
      }),
    );
    expect(bad.state.body).toMatchObject({ code: 'CSRF_ORIGIN_REJECTED' });
  });

  it('does not demand a token on a safe method', () => {
    const r = run(mw, req({ method: 'GET', cookies: `${REFRESH_COOKIE}=rt` }));
    expect(r.next).toBe(true);
  });
});
