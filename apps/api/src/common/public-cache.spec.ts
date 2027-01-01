import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, of, throwError } from 'rxjs';
import { Cacheable, PUBLIC_CACHE_TTL, PublicCacheInterceptor } from './public-cache';

interface Req {
  method: string;
  originalUrl?: string;
  url?: string;
  headers: Record<string, string | undefined>;
}

function setup(declared: number | undefined, cacheTtlSeconds: number) {
  const getAllAndOverride = jest.fn(() => declared);
  const interceptor = new PublicCacheInterceptor(
    { getAllAndOverride } as never,
    { cacheTtlSeconds } as never,
  );
  const handler = () => undefined;
  class Controller {}
  const run = (req: Partial<Req>, produce: () => Observable<unknown>) => {
    const headers = new Map<string, string>();
    const res = { setHeader: jest.fn((name: string, value: string) => headers.set(name, value)) };
    const fullReq: Req = { method: 'GET', headers: {}, ...req };
    const ctx = {
      getHandler: () => handler,
      getClass: () => Controller,
      switchToHttp: () => ({ getRequest: () => fullReq, getResponse: () => res }),
    } as unknown as ExecutionContext;
    const handle = jest.fn(produce);
    const values: unknown[] = [];
    const errors: unknown[] = [];
    let completed = false;
    const subscription = interceptor.intercept(ctx, { handle }).subscribe({
      next: (v) => values.push(v),
      error: (e: unknown) => errors.push(e),
      complete: () => {
        completed = true;
      },
    });
    return { headers, res, handle, values, errors, subscription, completed: () => completed };
  };
  return { interceptor, getAllAndOverride, handler, Controller, run };
}

describe('PublicCacheInterceptor: routes that are not cacheable', () => {
  it.each([undefined, 0, -30])('passes through when the declared ttl is %s', (declared) => {
    const { run } = setup(declared, 60);
    const r = run({ originalUrl: '/cars' }, () => of({ ok: true }));
    expect(r.values).toEqual([{ ok: true }]);
    expect(r.handle).toHaveBeenCalledTimes(1);
    expect(r.res.setHeader).not.toHaveBeenCalled();
  });

  it('reads the declared ttl from handler first, then class', () => {
    const { run, getAllAndOverride, handler, Controller } = setup(30, 60);
    run({ originalUrl: '/cars' }, () => of(1));
    expect(getAllAndOverride).toHaveBeenCalledWith(PUBLIC_CACHE_TTL, [handler, Controller]);
  });

  it('never caches a write: non-GET passes through with no cache headers', () => {
    const { run } = setup(30, 60);
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD']) {
      const r = run({ method, originalUrl: '/cars' }, () => of(method));
      expect(r.values).toEqual([method]);
      expect(r.res.setHeader).not.toHaveBeenCalled();
    }
  });
});

describe('PublicCacheInterceptor: cache headers without an in-process cache', () => {
  it('sets Cache-Control and X-Cache MISS, and always runs the handler, when ttl is off', () => {
    const { run } = setup(30, 0);
    const produce = jest.fn(() => of({ n: 1 }));
    for (let i = 0; i < 2; i++) {
      const r = run({ originalUrl: '/cars' }, produce);
      expect(r.headers.get('Cache-Control')).toBe('public, max-age=30, stale-while-revalidate=30');
      expect(r.headers.get('X-Cache')).toBe('MISS');
      expect(r.values).toEqual([{ n: 1 }]);
    }
    expect(produce).toHaveBeenCalledTimes(2);
  });

  it('treats a negative configured ttl as off', () => {
    const { run } = setup(30, -5);
    const r = run({ originalUrl: '/cars' }, () => of(1));
    expect(r.headers.get('X-Cache')).toBe('MISS');
    expect(r.handle).toHaveBeenCalledTimes(1);
  });
});

describe('PublicCacheInterceptor: in-process cache', () => {
  let now: number;
  let dateSpy: jest.SpyInstance;

  beforeEach(() => {
    now = 1_700_000_000_000;
    dateSpy = jest.spyOn(Date, 'now').mockImplementation(() => now);
  });
  afterEach(() => dateSpy.mockRestore());

  it('serves the second identical GET from memory as a HIT', () => {
    const { run } = setup(30, 60);
    const produce = jest.fn(() => of({ cars: [1, 2] }));

    const first = run({ originalUrl: '/cars?page=1' }, produce);
    expect(first.headers.get('Cache-Control')).toBe(
      'public, max-age=30, stale-while-revalidate=30',
    );
    expect(first.headers.get('X-Cache')).toBe('MISS');
    expect(first.values).toEqual([{ cars: [1, 2] }]);
    expect(first.completed()).toBe(true);

    const second = run({ originalUrl: '/cars?page=1' }, produce);
    expect(second.headers.get('X-Cache')).toBe('HIT');
    expect(second.values).toEqual([{ cars: [1, 2] }]);
    expect(produce).toHaveBeenCalledTimes(1);
  });

  it('keys entries by the full original url, query string included', () => {
    const { run } = setup(30, 60);
    const produce = jest.fn(() => of('body'));
    run({ originalUrl: '/cars?page=1' }, produce);
    const other = run({ originalUrl: '/cars?page=2' }, produce);
    expect(other.headers.get('X-Cache')).toBe('MISS');
    expect(produce).toHaveBeenCalledTimes(2);
  });

  it('falls back to url, then to an empty key, when originalUrl is absent', () => {
    const { run } = setup(30, 60);
    const produce = jest.fn(() => of('body'));
    run({ url: '/cars' }, produce);
    expect(run({ url: '/cars' }, produce).headers.get('X-Cache')).toBe('HIT');
    run({}, produce);
    expect(run({}, produce).headers.get('X-Cache')).toBe('HIT');
    expect(produce).toHaveBeenCalledTimes(2);
  });

  it('expires an entry after the route ttl, even when the configured ttl is longer', () => {
    const { run } = setup(10, 600);
    const produce = jest.fn(() => of('body'));
    run({ originalUrl: '/cars' }, produce);
    now += 9_999;
    expect(run({ originalUrl: '/cars' }, produce).headers.get('X-Cache')).toBe('HIT');
    now += 2;
    expect(run({ originalUrl: '/cars' }, produce).headers.get('X-Cache')).toBe('MISS');
    expect(produce).toHaveBeenCalledTimes(2);
    // The refreshed entry is cached again from the new fetch.
    expect(run({ originalUrl: '/cars' }, produce).headers.get('X-Cache')).toBe('HIT');
    expect(produce).toHaveBeenCalledTimes(2);
  });

  it('caps the entry lifetime at the configured ttl when that is shorter', () => {
    const { run } = setup(600, 5);
    const produce = jest.fn(() => of('body'));
    run({ originalUrl: '/cars' }, produce);
    now += 5_001;
    expect(run({ originalUrl: '/cars' }, produce).headers.get('X-Cache')).toBe('MISS');
    expect(produce).toHaveBeenCalledTimes(2);
  });

  it('does not remember an undefined body', () => {
    const { run } = setup(30, 60);
    const produce = jest.fn(() => of(undefined));
    run({ originalUrl: '/cars' }, produce);
    const second = run({ originalUrl: '/cars' }, produce);
    expect(second.headers.get('X-Cache')).toBe('MISS');
    expect(produce).toHaveBeenCalledTimes(2);
  });

  it('propagates a handler error and caches nothing for that key', () => {
    const { run } = setup(30, 60);
    const boom = new Error('query failed');
    const failing = run({ originalUrl: '/cars' }, () => throwError(() => boom));
    expect(failing.errors).toEqual([boom]);
    expect(failing.values).toEqual([]);

    const retry = run({ originalUrl: '/cars' }, () => of('recovered'));
    expect(retry.headers.get('X-Cache')).toBe('MISS');
    expect(retry.values).toEqual(['recovered']);
  });

  it('unsubscribes from the handler when the subscriber goes away', () => {
    const { run } = setup(30, 60);
    const teardown = jest.fn();
    const r = run({ originalUrl: '/cars' }, () => new Observable(() => teardown));
    r.subscription.unsubscribe();
    expect(teardown).toHaveBeenCalledTimes(1);
  });

  it('evicts the oldest entry once the cache is full', () => {
    const { run } = setup(30, 60);
    const produce = jest.fn(() => of('body'));
    for (let i = 0; i < 256; i++) {
      run({ originalUrl: `/cars/${i}` }, produce);
    }
    expect(produce).toHaveBeenCalledTimes(256);
    // One more distinct url pushes the oldest entry out.
    run({ originalUrl: '/cars/256' }, produce);
    expect(run({ originalUrl: '/cars/1' }, produce).headers.get('X-Cache')).toBe('HIT');
    expect(run({ originalUrl: '/cars/0' }, produce).headers.get('X-Cache')).toBe('MISS');
  });
});

describe('Cacheable decorator', () => {
  it('stores the declared seconds under PUBLIC_CACHE_TTL', () => {
    class CarsController {
      list(): void {}
    }
    const descriptor = Object.getOwnPropertyDescriptor(CarsController.prototype, 'list');
    Cacheable(45)(CarsController.prototype, 'list', descriptor as PropertyDescriptor);
    expect(new Reflector().get(PUBLIC_CACHE_TTL, CarsController.prototype.list)).toBe(45);
    expect(PUBLIC_CACHE_TTL).toBe('gap:public-cache-ttl-seconds');
  });
});
