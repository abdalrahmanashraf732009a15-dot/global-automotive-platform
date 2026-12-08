import { createHmac } from 'node:crypto';

/**
 * The only link between two events of the same visit, and the reason no visitor
 * identifier is stored.
 *
 * The browser keeps a random id in sessionStorage (cleared when the tab closes).
 * The API never writes that id: it writes HMAC(dailySalt, sessionId) truncated to
 * 16 bytes, where dailySalt = HMAC(secret, 'analytics-salt:' + day). The salt is
 * derived, never stored, so:
 *   - the raw session id cannot be recovered from the database;
 *   - the same session has a different hash tomorrow, so a visitor cannot be
 *     followed across days (this is also why a returning-visitor rate is not
 *     reported: the data to compute one deliberately does not exist);
 *   - rotating the secret invalidates every stored hash's link to any future row.
 */

/** Calendar day (YYYY-MM-DD) in the reporting timezone. */
export function dayKey(now: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** The key for one day. Not stored anywhere; recomputed from the secret. */
export function dailySalt(secret: string, day: string): Buffer {
  return createHmac('sha256', secret).update(`analytics-salt:${day}`).digest();
}

/** 16-byte session hash for one day. */
export function sessionHash(secret: string, day: string, sessionId: string): Buffer {
  return createHmac('sha256', dailySalt(secret, day)).update(sessionId).digest().subarray(0, 16);
}
