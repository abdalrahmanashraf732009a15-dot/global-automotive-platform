import type { NextFunction, Request, Response } from 'express';
import { hiddenSurfaceMiddleware } from './hidden-surface.middleware';

/**
 * The gate itself, without a server (order 060 WP57). The integration suite proves
 * the answers a real request gets; these cases prove the matching rule: a prefix is
 * a whole path segment, a trailing slash and a query string change nothing, and a
 * flag that is on lets the request through untouched.
 */

type Recorded = { status?: number; body?: unknown; nextCalled: boolean };

function run(url: string, headers: Record<string, string> = {}, method = 'GET'): Recorded {
  const recorded: Recorded = { nextCalled: false };
  const req = { originalUrl: url, url, headers, method } as unknown as Request;
  const res = {
    status(code: number) {
      recorded.status = code;
      return this;
    },
    json(body: unknown) {
      recorded.body = body;
      return this;
    },
  } as unknown as Response;
  const next: NextFunction = () => {
    recorded.nextCalled = true;
  };
  hiddenSurfaceMiddleware()(req, res, next);
  return recorded;
}

const KEYS = ['FEATURE_STORE', 'FEATURE_DEALERS', 'FEATURE_WORKSHOPS', 'FEATURE_CONTACT'] as const;

describe('hiddenSurfaceMiddleware', () => {
  const saved: Record<string, string | undefined> = {};
  beforeAll(() => {
    for (const key of KEYS) saved[key] = process.env[key];
    for (const key of KEYS) delete process.env[key];
  });
  afterAll(() => {
    for (const key of KEYS) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });
  afterEach(() => {
    for (const key of KEYS) delete process.env[key];
  });

  it('answers 410 for every store path and for the dealer directory', () => {
    for (const path of ['/cart', '/checkout', '/orders', '/payments', '/dealers']) {
      const recorded = run(path);
      expect(recorded.status).toBe(410);
      expect(recorded.body).toEqual({
        code: 'FEATURE_HIDDEN',
        message: `This surface is not available (${path})`,
      });
      expect(recorded.nextCalled).toBe(false);
    }
  });

  it('matches a whole segment: a nested path and a trailing slash are the same surface', () => {
    expect(run('/cart/items').status).toBe(410);
    expect(run('/cart/').status).toBe(410);
    expect(run('/orders/2026/12').status).toBe(410);
  });

  it('matches canonical and legacy API paths, not only unversioned paths', () => {
    for (const path of ['/api/v1/cart', '/api/cart/items', '/api/v1/dealers', '/api/dealers']) {
      expect(run(path).status).toBe(410);
    }
    expect(run('/api/v1/cartography').nextCalled).toBe(true);
  });

  it('drops the query string before matching', () => {
    expect(run('/dealers?region=cairo').status).toBe(410);
  });

  it('does not touch a path that merely starts with the same letters', () => {
    for (const path of ['/cartography', '/order-status', '/payments-history']) {
      const recorded = run(path);
      expect(recorded.status).toBeUndefined();
      expect(recorded.nextCalled).toBe(true);
    }
  });

  it('lets every other path through', () => {
    for (const path of ['/vehicles', '/search', '/contact', '/workshops', '/']) {
      expect(run(path).nextCalled).toBe(true);
    }
  });

  it('follows the flag: with FEATURE_STORE=true the store paths are not refused here', () => {
    process.env.FEATURE_STORE = 'true';
    expect(run('/cart').nextCalled).toBe(true);
    // The dealer flag is separate, so the dealer directory stays refused.
    expect(run('/dealers').status).toBe(410);
  });

  it('follows the dealer flag on its own', () => {
    process.env.FEATURE_DEALERS = 'true';
    expect(run('/dealers').nextCalled).toBe(true);
    expect(run('/cart').status).toBe(410);
  });

  it('matches the path Express will serve: case and dot segments change nothing', () => {
    process.env.FEATURE_WORKSHOPS = 'false';
    process.env.FEATURE_CONTACT = 'false';
    expect(run('/API/V1/SERVICE-CENTERS').status).toBe(410);
    expect(run('/api/v1/./service-centers').status).toBe(410);
    expect(run('/API/V1/CONTACT', {}, 'POST').status).toBe(410);
    expect(run('/api/v1/./contact', {}, 'POST').status).toBe(410);
    expect(run('/api/v1/contact/.', {}, 'POST').status).toBe(410);
    expect(run('/api/v1/contactography', {}, 'POST').nextCalled).toBe(true);
  });

  it('keeps the service centres and the contact form open whatever the other flags say', () => {
    process.env.FEATURE_WORKSHOPS = 'false';
    process.env.FEATURE_CONTACT = 'false';
    expect(run('/workshops').nextCalled).toBe(true);
    expect(run('/contact').nextCalled).toBe(true);
  });
});
