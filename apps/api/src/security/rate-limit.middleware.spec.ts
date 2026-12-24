import type { NextFunction, Request, Response } from 'express';
import { AppConfig } from '../config/env';
import {
  FixedWindowCounter,
  RATE_LIMIT_WINDOW_MS,
  clientIp,
  isServerToServer,
} from '../common/throttle/fixed-window';
import { SecurityRateLimitMiddleware } from './rate-limit.middleware';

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

function fakeReq(over: Partial<Request> = {}): Request {
  return {
    method: 'GET',
    path: '/vehicles',
    // A browser-marked request by default, so the per-visitor bucket is the one under test.
    headers: { 'sec-fetch-site': 'same-origin' },
    ip: '203.0.113.7',
    socket: { remoteAddress: '203.0.113.7' },
    ...over,
  } as unknown as Request;
}

describe('FixedWindowCounter', () => {
  it('allows exactly the limit and refuses the next request in the same window', () => {
    const counter = new FixedWindowCounter(3);
    const now = 1_000_000;
    expect(counter.hit('ip:1', now).allowed).toBe(true);
    expect(counter.hit('ip:1', now).allowed).toBe(true);
    const third = counter.hit('ip:1', now);
    expect(third).toMatchObject({ allowed: true, remaining: 0, count: 3 });
    const fourth = counter.hit('ip:1', now);
    expect(fourth.allowed).toBe(false);
    expect(fourth.retryAfterSeconds).toBeGreaterThan(0);
  });

  it('keeps one bucket per client, so one client cannot drain another', () => {
    const counter = new FixedWindowCounter(1);
    const now = 5_000;
    expect(counter.hit('ip:a', now).allowed).toBe(true);
    expect(counter.hit('ip:a', now).allowed).toBe(false);
    expect(counter.hit('ip:b', now).allowed).toBe(true);
  });

  it('resets when the window ends', () => {
    const counter = new FixedWindowCounter(1);
    expect(counter.hit('ip:a', 0).allowed).toBe(true);
    expect(counter.hit('ip:a', RATE_LIMIT_WINDOW_MS - 1).allowed).toBe(false);
    expect(counter.hit('ip:a', RATE_LIMIT_WINDOW_MS).allowed).toBe(true);
  });

  it('refuses a limit that is not a positive integer', () => {
    expect(() => new FixedWindowCounter(0)).toThrow(/integer >= 1/);
    expect(() => new FixedWindowCounter(1.5)).toThrow(/integer >= 1/);
  });

  it('stays bounded: the oldest entry is evicted at the cap and expired windows are dropped', () => {
    const counter = new FixedWindowCounter(5, RATE_LIMIT_WINDOW_MS, 2);
    counter.hit('a', 0);
    counter.hit('b', 0);
    expect(counter.size).toBe(2);
    // full table, all windows live: the oldest entry goes so memory cannot grow
    counter.hit('c', 10);
    expect(counter.size).toBe(2);
    // past the window: the expired entries are dropped rather than carried forward
    counter.hit('d', RATE_LIMIT_WINDOW_MS + 1);
    expect(counter.size).toBe(2);
    // 'a' was evicted earlier, so it starts a fresh window instead of inheriting one
    expect(counter.hit('a', RATE_LIMIT_WINDOW_MS + 2).allowed).toBe(true);
    expect(counter.size).toBe(2);
  });
});

describe('clientIp', () => {
  it('uses the resolved client address and strips the IPv4-mapped prefix', () => {
    expect(clientIp(fakeReq({ ip: '198.51.100.9' }))).toBe('198.51.100.9');
    expect(clientIp(fakeReq({ ip: '::ffff:198.51.100.9' }))).toBe('198.51.100.9');
  });

  it('falls back to the socket address, then to a constant', () => {
    expect(
      clientIp(
        fakeReq({
          ip: undefined,
          socket: { remoteAddress: '10.0.0.4' },
        } as unknown as Partial<Request>),
      ),
    ).toBe('10.0.0.4');
    expect(
      clientIp(fakeReq({ ip: undefined, socket: undefined } as unknown as Partial<Request>)),
    ).toBe('unknown');
  });
});

describe('isServerToServer', () => {
  it('treats a request with neither Origin nor Sec-Fetch-* as server-to-server', () => {
    expect(isServerToServer(fakeReq({ headers: {} }))).toBe(true);
    expect(isServerToServer(fakeReq({ headers: { 'user-agent': 'node' } }))).toBe(true);
  });

  it('treats a request with Origin or any Sec-Fetch-* header as a browser request', () => {
    expect(isServerToServer(fakeReq({ headers: { origin: 'http://localhost:3000' } }))).toBe(false);
    expect(isServerToServer(fakeReq({ headers: { 'sec-fetch-site': 'same-origin' } }))).toBe(false);
    expect(isServerToServer(fakeReq({ headers: { 'sec-fetch-mode': 'cors' } }))).toBe(false);
    // header names are case-insensitive
    expect(isServerToServer(fakeReq({ headers: { 'Sec-Fetch-Dest': 'empty' } }))).toBe(false);
  });
});

describe('SecurityRateLimitMiddleware', () => {
  function run(
    mw: SecurityRateLimitMiddleware,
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

  it('passes an allowed request through and publishes the limit in the headers', () => {
    const mw = new SecurityRateLimitMiddleware(cfg({ securityRateLimitPerMinute: 100 }));
    const r = run(mw, fakeReq());
    expect(r.next).toBe(true);
    expect(r.headers['ratelimit-limit']).toBe('100');
    expect(r.headers['ratelimit-remaining']).toBe('99');
    expect(r.headers['ratelimit-policy']).toBe('100;w=60');
    expect(Number(r.headers['ratelimit-reset'])).toBeGreaterThan(0);
    // the X-RateLimit-* family belongs to the throttler, so this layer leaves it alone
    expect(r.headers['x-ratelimit-limit']).toBeUndefined();
  });

  it('refuses the request over the limit with 429, Retry-After and the platform error shape', () => {
    const mw = new SecurityRateLimitMiddleware(cfg({ securityRateLimitPerMinute: 1 }));
    expect(run(mw, fakeReq()).next).toBe(true);
    const r = run(mw, fakeReq({ id: 'req-42' } as unknown as Partial<Request>));
    expect(r.next).toBe(false);
    expect(r.state.status).toBe(429);
    expect(r.headers['retry-after']).toBe(r.headers['ratelimit-reset']);
    expect(r.state.body).toMatchObject({
      statusCode: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      requestId: 'req-42',
    });
    expect((r.state.body as { message: string }).message).toContain('1 per minute');
  });

  it('counts each client separately', () => {
    const mw = new SecurityRateLimitMiddleware(cfg({ securityRateLimitPerMinute: 1 }));
    expect(run(mw, fakeReq({ ip: '198.51.100.1' })).next).toBe(true);
    expect(run(mw, fakeReq({ ip: '198.51.100.1' })).next).toBe(false);
    expect(run(mw, fakeReq({ ip: '198.51.100.2' })).next).toBe(true);
  });

  it('leaves a server-to-server request to its own middleware: passed through, not counted here', () => {
    const mw = new SecurityRateLimitMiddleware(
      cfg({ securityRateLimitPerMinute: 1, securityServerRateLimitPerMinute: 3 }),
    );
    // No Origin, no Sec-Fetch-*: the web tier's own call. It is counted by
    // ServerToServerRateLimitMiddleware, so this counter must neither spend the visitor's
    // bucket on it nor write this bucket's headers over the server bucket's.
    for (let i = 0; i < 10; i++) {
      const server = run(mw, fakeReq({ headers: {} }));
      expect(server.next).toBe(true);
      expect(server.headers['ratelimit-limit']).toBeUndefined();
      expect(server.headers['ratelimit-bucket']).toBeUndefined();
    }
    // the visitor's bucket on the same address is untouched by all of that
    const visitor = run(mw, fakeReq());
    expect(visitor.next).toBe(true);
    expect(visitor.headers['ratelimit-limit']).toBe('1');
    expect(visitor.headers['ratelimit-bucket']).toBe('client');
    expect(run(mw, fakeReq()).next).toBe(false);
  });
});
