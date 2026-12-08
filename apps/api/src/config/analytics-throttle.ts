import './env'; // side effect: loads .env before reading process.env

/**
 * Ingest rate limit for the @Throttle decorator (decorators evaluate at import
 * time, so this reads process.env directly - same source and validation rules as
 * loadConfig). A page load sends at most a couple of batches, so 60/minute per
 * client is generous for a real visitor and still bounds a misbehaving client.
 */
const raw = process.env.ANALYTICS_RATE_LIMIT_PER_MINUTE;
const limit = raw === undefined || raw === '' ? 60 : Number(raw);
if (!Number.isInteger(limit) || limit < 1) {
  throw new Error(`ANALYTICS_RATE_LIMIT_PER_MINUTE must be an integer >= 1 (got "${raw}")`);
}

export const ANALYTICS_THROTTLE = { limit, ttl: 60_000 } as const;
