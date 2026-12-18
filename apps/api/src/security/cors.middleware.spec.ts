import type { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../config/env';
import { CorsAllowlistMiddleware, parseCorsAllowlist } from './cors.middleware';

function cfg(origins: string[] = ['http://localhost:3000', 'https://vision.example']): AppConfig {
  return {
    securityRateLimitPerMinute: 100,
    webOrigins: origins,
    jwtAccessSecret: 'z'.repeat(40),
    cookieSecure: true,
    logLevel: 'silent',
  } as AppConfig;
}

function fakeRes() {
  const headers: Record<string, string> = {};
  const state = { status: 0, body: undefined as unknown, ended: false };
  const res = {
    headersSent: false,
    setHeader: (k: string, v: string): void => {
      headers[k.toLowerCase()] = String(v);
    },
    vary: (k: string): void => {
      headers.vary = k;
    },
    status: (n: number): unknown => {
      state.status = n;
      return res;
    },
    json: (b: unknown): unknown => {
      state.body = b;
      return res;
    },
    end: (): unknown => {
      state.ended = true;
      return res;
    },
  };
  return { res: res as unknown as Response, headers, state };
}

function req(over: { method?: string; headers?: Record<string, string> } = {}): Request {
  return {
    method: over.method ?? 'GET',
    headers: over.headers ?? {},
    path: '/vehicles',
    id: 'c-1',
  } as unknown as Request;
}

function run(mw: CorsAllowlistMiddleware, request: Request) {
  const { res, headers, state } = fakeRes();
  let nextCalled = false;
  const next: NextFunction = () => {
    nextCalled = true;
  };
  mw.use(request, res, next);
  return { headers, state, next: nextCalled };
}

describe('parseCorsAllowlist', () => {
  it('accepts bare origins and trims the list', () => {
    expect(parseCorsAllowlist([' http://localhost:3000 ', 'https://vision.example'])).toEqual([
      'http://localhost:3000',
      'https://vision.example',
    ]);
  });

  it('refuses a wildcard, an empty list, a path and a non-URL', () => {
    expect(() => parseCorsAllowlist(['*'])).toThrow(/wildcard/);
    expect(() => parseCorsAllowlist(['https://*.example'])).toThrow(/wildcard/);
    expect(() => parseCorsAllowlist([])).toThrow(/at least one explicit origin/);
    expect(() => parseCorsAllowlist(['   '])).toThrow(/at least one explicit origin/);
    expect(() => parseCorsAllowlist(['https://vision.example/app'])).toThrow(/bare origin/);
    expect(() => parseCorsAllowlist(['not a url'])).toThrow(/not a URL origin/);
  });
});

describe('CorsAllowlistMiddleware', () => {
  const mw = new CorsAllowlistMiddleware(cfg());

  it('refuses to be built from a wildcard allowlist', () => {
    expect(() => new CorsAllowlistMiddleware(cfg(['*']))).toThrow(/wildcard/);
  });

  it('passes a request with no Origin through, setting only Vary', () => {
    const r = run(mw, req());
    expect(r.next).toBe(true);
    expect(r.headers['access-control-allow-origin']).toBeUndefined();
    expect(r.headers.vary).toBe('Origin');
  });

  it('answers an allowed origin with the CORS headers it needs', () => {
    const r = run(mw, req({ headers: { origin: 'https://vision.example' } }));
    expect(r.next).toBe(true);
    expect(r.headers['access-control-allow-origin']).toBe('https://vision.example');
    expect(r.headers['access-control-allow-credentials']).toBe('true');
    expect(r.headers['access-control-expose-headers']).toContain('Retry-After');
    expect(r.headers['access-control-expose-headers']).toContain('X-CSRF-Token');
  });

  it('refuses a non-allowlisted origin with 403 instead of a headerless response', () => {
    const r = run(mw, req({ headers: { origin: 'https://evil.example' } }));
    expect(r.next).toBe(false);
    expect(r.state.status).toBe(403);
    expect(r.headers['access-control-allow-origin']).toBeUndefined();
    expect(r.state.body).toMatchObject({ code: 'CORS_ORIGIN_DENIED', requestId: 'c-1' });
  });

  it('answers preflight from an allowed origin and refuses preflight from any other', () => {
    const ok = run(
      mw,
      req({
        method: 'OPTIONS',
        headers: {
          origin: 'http://localhost:3000',
          'access-control-request-method': 'POST',
        },
      }),
    );
    expect(ok.next).toBe(false);
    expect(ok.state.status).toBe(204);
    expect(ok.state.ended).toBe(true);
    expect(ok.headers['access-control-allow-methods']).toBe('GET, POST, OPTIONS');
    expect(ok.headers['access-control-allow-headers']).toContain('X-CSRF-Token');
    expect(ok.headers['access-control-max-age']).toBe('600');

    const bad = run(
      mw,
      req({
        method: 'OPTIONS',
        headers: {
          origin: 'https://evil.example',
          'access-control-request-method': 'POST',
        },
      }),
    );
    expect(bad.state.status).toBe(403);
    expect(bad.headers['access-control-allow-methods']).toBeUndefined();
  });

  it('does not treat a plain OPTIONS without an access-control-request-method as preflight', () => {
    const r = run(mw, req({ method: 'OPTIONS', headers: { origin: 'http://localhost:3000' } }));
    expect(r.next).toBe(true);
  });
});
