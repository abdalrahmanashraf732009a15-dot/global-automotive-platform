import './env'; // side effect: loads .env before reading process.env

/**
 * Rate limit for the public contact form, for the @Throttle decorator.
 *
 * POST /contact writes a row on every accepted request and needs no account, so it
 * is the one public route where the limit is the only thing between an open form and
 * a table full of one client's submissions. Default 5/minute: a person writing to a
 * site does not send more than that, and a client that does is not a person.
 *
 * Decorators evaluate at import time, before DI config exists, so this reads
 * process.env directly - same source, same validation rules as loadConfig().
 */
const raw = process.env.CONTACT_RATE_LIMIT_PER_MINUTE;
const limit = raw === undefined || raw === '' ? 5 : Number(raw);
if (!Number.isInteger(limit) || limit < 1) {
  throw new Error(`CONTACT_RATE_LIMIT_PER_MINUTE must be an integer >= 1 (got "${raw}")`);
}

export const CONTACT_THROTTLE = { limit, ttl: 60_000 } as const;
