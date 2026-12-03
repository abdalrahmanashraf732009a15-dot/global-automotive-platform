import Redis from 'ioredis';
import { ThrottlerStorage } from '@nestjs/throttler';
import { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';

/**
 * Atomic increment-with-expiry in one Lua script so two API instances count together.
 * Returns [hits, pttl]. Compatible with Redis >= 6 (INCR / PEXPIRE / PTTL).
 */
const LUA = `
local c = redis.call('INCR', KEYS[1])
if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local t = redis.call('PTTL', KEYS[1])
if t < 0 then t = tonumber(ARGV[1]) end
return {c, t}
`;

/** Redis-backed ThrottlerStorage: shared across API instances via REDIS_URL. */
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly redis: Redis) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    _blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const fullKey = `rl:${throttlerName}:${key}`;
    const [hits, ttlMs] = (await this.redis.eval(LUA, 1, fullKey, ttl)) as [number, number];
    const isBlocked = hits > limit;
    return {
      totalHits: hits,
      timeToExpire: ttlMs,
      isBlocked,
      timeToBlockExpire: isBlocked ? ttlMs : 0,
    };
  }
}

/**
 * Fail-fast client options: a down Redis rejects each command quickly instead of
 * queueing requests until they time out. Reconnect attempts continue in the background.
 */
export function createRateLimitRedis(url: string): Redis {
  // lazyConnect + explicit connect() during Nest init: by the time the app serves
  // requests the client is either ready (server up) or ended (server down), so
  // enableOfflineQueue=false gives a fast, honest reject on every command while the
  // store is down instead of queueing requests until they time out.
  const redis = new Redis(url, {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 2000,
    commandTimeout: 2000,
  });
  // Connection-level events are surfaced per request by the guard's loud log;
  // swallow the emitter event so an error cannot crash the process.
  redis.on('error', () => {});
  return redis;
}
