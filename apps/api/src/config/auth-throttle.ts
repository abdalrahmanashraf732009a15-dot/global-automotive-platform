import './env'; // side effect: loads .env before reading process.env

/**
 * Auth-route rate limit for the @Throttle decorator (decorators evaluate at import
 * time, before DI config exists, so this reads process.env directly - same source,
 * same validation rules as loadConfig). Default 10/minute: the existing number,
 * not a new one.
 */
const raw = process.env.AUTH_RATE_LIMIT_PER_MINUTE;
const limit = raw === undefined || raw === '' ? 10 : Number(raw);
if (!Number.isInteger(limit) || limit < 1) {
  throw new Error(`AUTH_RATE_LIMIT_PER_MINUTE must be an integer >= 1 (got "${raw}")`);
}

export const AUTH_THROTTLE = { limit, ttl: 60_000 } as const;
