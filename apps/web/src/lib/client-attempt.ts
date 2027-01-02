/**
 * Idempotent-create attempts (post / comment / garage car): one
 * client-generated UUID per content fingerprint. A retry of the same
 * content reuses the UUID, so the API replays the row it already
 * created instead of duplicating it; editing the content changes the
 * fingerprint and mints a fresh UUID, and success clears the attempt
 * so posting the same words again is a new post, not a replay.
 */
export type ClientAttempt = { clientId: string; fingerprint: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isClientId(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value);
}

export function newClientId(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') return cryptoObj.randomUUID();
  const bytes = new Uint8Array(16);
  cryptoObj.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The attempt to send for this content: the current one while the
 *  fingerprint still matches, otherwise a fresh UUID. */
export function attemptFor(
  current: ClientAttempt | null,
  fingerprint: string,
  mint: () => string = newClientId,
): ClientAttempt {
  if (current && current.fingerprint === fingerprint && isClientId(current.clientId))
    return current;
  return { clientId: mint(), fingerprint };
}

/** Content fingerprint: the exact normalized fields the API compares
 *  on replay, so any edit that would conflict also renews the UUID. */
export function contentFingerprint(parts: readonly (string | boolean | null)[]): string {
  return JSON.stringify(parts);
}
