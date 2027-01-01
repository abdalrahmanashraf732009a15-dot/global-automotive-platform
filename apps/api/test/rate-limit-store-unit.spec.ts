import type Redis from 'ioredis';
import { createRateLimitRedis, RedisThrottlerStorage } from '../src/common/throttle/redis-store';
import {
  getStoreErrorCounts,
  recordStoreError,
  resetStoreErrorCounts,
  resolveStoreErrorMode,
} from '../src/common/throttle/store-error';

/**
 * UNIT test over the rate-limit store logic with a stubbed Redis client.
 *
 * It does not touch a real Redis and must not be read as covering the redis path:
 * test/rate-limit-redis.spec.ts does that and needs a live server (CI provides one
 * as the redis:7 service container). What this covers is the store's own decisions -
 * the key it builds, how it maps [hits, pttl] to a ThrottlerStorageRecord, when it
 * reports a block, and the failure policy and counters around a store error.
 */
type EvalArgs = [script: string, numKeys: number, key: string, ttl: number];

function stubRedis(reply: [number, number]): { redis: Redis; calls: EvalArgs[] } {
  const calls: EvalArgs[] = [];
  const redis = {
    eval: async (...args: EvalArgs) => {
      calls.push(args);
      return reply;
    },
  } as unknown as Redis;
  return { redis, calls };
}

describe('RedisThrottlerStorage (stub client)', () => {
  const storage = (reply: [number, number]) => {
    const { redis, calls } = stubRedis(reply);
    return { store: new RedisThrottlerStorage(redis), calls };
  };

  it('counts the hit, namespaces the key, and passes the ttl through', async () => {
    const { store, calls } = storage([1, 60_000]);
    const rec = await store.increment('1.2.3.4', 60_000, 5, 0, 'auth');
    expect(calls).toHaveLength(1);
    const [script, numKeys, key, ttl] = calls[0];
    expect(script).toContain("redis.call('INCR'");
    expect(numKeys).toBe(1);
    expect(key).toBe('rl:auth:1.2.3.4');
    expect(ttl).toBe(60_000);
    expect(rec).toEqual({
      totalHits: 1,
      timeToExpire: 60_000,
      isBlocked: false,
      timeToBlockExpire: 0,
    });
  });

  it('reports a block only once the limit is exceeded', async () => {
    const atLimit = await storage([5, 30_000]).store.increment('k', 30_000, 5, 0, 'public');
    expect(atLimit.isBlocked).toBe(false);
    expect(atLimit.timeToBlockExpire).toBe(0);

    const overLimit = await storage([6, 30_000]).store.increment('k', 30_000, 5, 0, 'public');
    expect(overLimit.isBlocked).toBe(true);
    expect(overLimit.totalHits).toBe(6);
    expect(overLimit.timeToBlockExpire).toBe(30_000);
  });

  it('surfaces a store rejection instead of swallowing it', async () => {
    const redis = {
      eval: async () => {
        throw new Error('store down');
      },
    } as unknown as Redis;
    const store = new RedisThrottlerStorage(redis);
    await expect(store.increment('k', 1000, 5, 0, 'public')).rejects.toThrow('store down');
  });
});

describe('rate-limit store failure policy', () => {
  it('uses the configured policy when one is set, whatever the path', () => {
    expect(resolveStoreErrorMode('open', '/auth/login')).toBe('open');
    expect(resolveStoreErrorMode('closed', '/vehicles')).toBe('closed');
  });

  it('defaults to closed on credential routes and open everywhere else', () => {
    expect(resolveStoreErrorMode(null, '/auth/login')).toBe('closed');
    expect(resolveStoreErrorMode(null, '/auth')).toBe('closed');
    expect(resolveStoreErrorMode(null, '/vehicles/abc')).toBe('open');
    expect(resolveStoreErrorMode(null, '/')).toBe('open');
  });

  it('matches the route, not the URL, once the surface is versioned (WP63)', () => {
    // The policy names /auth/*, so it has to keep holding when the same route is reached
    // under the version segment; otherwise a Redis outage silently removes brute-force
    // protection from the credential endpoints.
    expect(resolveStoreErrorMode(null, '/api/v1/auth/login')).toBe('closed');
    expect(resolveStoreErrorMode(null, '/api/v1/auth')).toBe('closed');
    expect(resolveStoreErrorMode(null, '/api/v1/vehicles/abc')).toBe('open');
    expect(resolveStoreErrorMode(null, '/api/v1')).toBe('open');
  });

  it('classifies the path the router serves, not its literal spelling', () => {
    expect(resolveStoreErrorMode(null, '/API/V1/AUTH/REFRESH')).toBe('closed');
    expect(resolveStoreErrorMode(null, '/api/v1/./auth/register')).toBe('closed');
    expect(resolveStoreErrorMode(null, '/api/v1/vehicles/../auth/login')).toBe('closed');
    expect(resolveStoreErrorMode(null, '/api/v1/authentication')).toBe('open');
    expect(resolveStoreErrorMode(null, '/API/V1/VEHICLES')).toBe('open');
  });

  it('counts errors per policy and resets', () => {
    resetStoreErrorCounts();
    recordStoreError('open', '/vehicles', new Error('down'));
    recordStoreError('closed', '/auth/login', 'not an Error instance');
    recordStoreError('closed', '/auth/refresh', new Error('down'));
    expect(getStoreErrorCounts()).toEqual({ open: 1, closed: 2, total: 3 });
    resetStoreErrorCounts();
    expect(getStoreErrorCounts()).toEqual({ open: 0, closed: 0, total: 0 });
  });
});

describe('createRateLimitRedis', () => {
  it('builds a fail-fast client that rejects rather than queues', () => {
    const client = createRateLimitRedis('redis://127.0.0.1:1');
    expect(client.options.enableOfflineQueue).toBe(false);
    expect(client.options.maxRetriesPerRequest).toBe(1);
    expect(client.options.lazyConnect).toBe(true);
    client.disconnect();
  });
});
