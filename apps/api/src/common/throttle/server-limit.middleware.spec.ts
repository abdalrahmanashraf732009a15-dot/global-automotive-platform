import type { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../../config/env';
import {
  SERVER_LIMIT_BUCKET,
  SERVER_LIMIT_CODE,
  ServerToServerRateLimitMiddleware,
} from './server-limit.middleware';

function cfg(over: Partial<AppConfig> = {}): AppConfig {
  return {
    securityRateLimitPerMinute: 100,
    securityServerRateLimitPerMinute: 1000,
    webOrigins: ['http://localhost:3000'],
    jwtAccessSecret: 'x'.repeat(40),
    cookieSecure: true,
    logLevel: 'silent',
    ...over,
  } as AppConfig;
}

function fakeRes() {
  const headers: Record<string, string> = {};
  const state = { status: 0, body: undefined as unknown };
  const res = {
    headersSent: false,
    setHeader: (k: string, v: string): void => {
      headers[k.toLowerCase()] = String(v);
    },
    getHeader: (k: string): string | undefined => headers[k.toLowerCase()],
    status: (n: number): unknown => {
      state.status = n;
      return res;
    },
    json: (b: unknown): unknown => {
      state.body = b;
      return res;
    },
  };
  return { res: res as unknown as Response, headers, state };
}

/** A request the web tier's own server-side fetch sends: no Origin, no Sec-Fetch-*. */
function serverReq(over: Partial<Request> = {}): Request {
  return {
    method: 'GET',
    path: '/vehicles',
    headers: {},
    ip: '198.51.100.20',
    socket: { remoteAddress: '198.51.100.20' },
    ...over,
  } as unknown as Request;
}

/** A browser request: it always carries Origin or a Sec-Fetch-* header. */
function browserReq(over: Partial<Request> = {}): Request {
  return serverReq({ headers: { origin: 'http://localhost:3000' }, ...over });
}

describe('ServerToServerRateLimitMiddleware', () => {
  function run(
    mw: ServerToServerRateLimitMiddleware,
    req: Request,
  ): { headers: Record<string, string>; state: { status: number; body: unknown }; next: boolean } {
    const { res, headers, state } = fakeRes();
    let nextCalled = false;
    const next: NextFunction = () => {
      nextCalled = true;
    };
    mw.use(req, res, next);
    return { headers, state, next: nextCalled };
  }

  it('passes a browser request straight through: the client bucket owns it, not this one', () => {
    const mw = new ServerToServerRateLimitMiddleware(cfg());
    const r = run(mw, browserReq());
    expect(r.next).toBe(true);
    // nothing written: SecurityRateLimitMiddleware publishes this request's headers, and a
    // second writer would only overwrite them with another bucket's numbers.
    expect(r.headers['ratelimit-limit']).toBeUndefined();
    expect(r.headers['ratelimit-bucket']).toBeUndefined();
  });

  it('treats a Sec-Fetch-* header as browser evidence, like Origin', () => {
    const mw = new ServerToServerRateLimitMiddleware(cfg());
    const r = run(mw, serverReq({ headers: { 'sec-fetch-site': 'same-origin' } }));
    expect(r.next).toBe(true);
    expect(r.headers['ratelimit-limit']).toBeUndefined();
  });

  it('gives a server-to-server request its own bucket and the 1000/minute ceiling', () => {
    const mw = new ServerToServerRateLimitMiddleware(cfg());
    const r = run(mw, serverReq());
    expect(r.next).toBe(true);
    expect(r.headers['ratelimit-bucket']).toBe(SERVER_LIMIT_BUCKET);
    expect(r.headers['ratelimit-bucket']).toBe('server');
    expect(r.headers['ratelimit-limit']).toBe('1000');
    expect(r.headers['ratelimit-remaining']).toBe('999');
    expect(r.headers['ratelimit-policy']).toBe('1000;w=60');
    expect(Number(r.headers['ratelimit-reset'])).toBeGreaterThan(0);
    // the X-RateLimit-* family belongs to the throttler, so this layer leaves it alone
    expect(r.headers['x-ratelimit-limit']).toBeUndefined();
  });

  it('allows exactly 1000 server requests in a window and refuses the 1001st with 429 SERVER_LIMIT', () => {
    const mw = new ServerToServerRateLimitMiddleware(cfg());
    for (let i = 1; i <= 1000; i++) {
      const r = run(mw, serverReq());
      expect(r.next).toBe(true);
      if (i === 1000) expect(r.headers['ratelimit-remaining']).toBe('0');
    }

    const refused = run(mw, serverReq({ id: 'req-1001' } as unknown as Partial<Request>));
    expect(refused.next).toBe(false);
    expect(refused.state.status).toBe(429);
    expect(refused.state.body).toMatchObject({
      statusCode: 429,
      code: SERVER_LIMIT_CODE,
      requestId: 'req-1001',
    });
    expect(SERVER_LIMIT_CODE).toBe('SERVER_LIMIT');
    expect(refused.headers['ratelimit-bucket']).toBe('server');
    expect(refused.headers['ratelimit-limit']).toBe('1000');
    expect(refused.headers['ratelimit-remaining']).toBe('0');
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expect(refused.headers['retry-after']).toBe(refused.headers['ratelimit-reset']);
    expect((refused.state.body as { message: string }).message).toContain('1000 per minute');
  });

  it('counts each source address separately, so one server cannot drain another', () => {
    const mw = new ServerToServerRateLimitMiddleware(cfg({ securityServerRateLimitPerMinute: 1 }));
    expect(run(mw, serverReq({ ip: '198.51.100.1' })).next).toBe(true);
    expect(run(mw, serverReq({ ip: '198.51.100.1' })).next).toBe(false);
    expect(run(mw, serverReq({ ip: '198.51.100.2' })).next).toBe(true);
  });

  it('keeps a browser request from spending the server bucket', () => {
    const mw = new ServerToServerRateLimitMiddleware(cfg({ securityServerRateLimitPerMinute: 1 }));
    for (let i = 0; i < 5; i++) expect(run(mw, browserReq()).next).toBe(true);
    const server = run(mw, serverReq());
    expect(server.next).toBe(true);
    expect(server.headers['ratelimit-remaining']).toBe('0');
  });

  it('reads its ceiling from the deployment config', () => {
    const mw = new ServerToServerRateLimitMiddleware(
      cfg({ securityServerRateLimitPerMinute: 250 }),
    );
    const r = run(mw, serverReq());
    expect(r.headers['ratelimit-limit']).toBe('250');
    expect(r.headers['ratelimit-policy']).toBe('250;w=60');
  });

  it('refuses a limit that is not a positive integer', () => {
    expect(
      () => new ServerToServerRateLimitMiddleware(cfg({ securityServerRateLimitPerMinute: 0 })),
    ).toThrow(/integer >= 1/);
  });
});
