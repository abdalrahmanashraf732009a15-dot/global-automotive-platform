import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/**
 * The two one-time links, and the rule that makes each of them work exactly once
 * without a table recording what has been used.
 *
 * A link is an HMAC over a small claim set: who it is for, which address, when it
 * expires, and — for a reset — a fingerprint of the password hash it was issued
 * against. Redemption changes one of those facts:
 *
 *   - a confirmation sets `users.email_verified_at`, and the flow refuses a link whose
 *     user is already confirmed, so a second use is dead;
 *   - a reset replaces `users.password_hash`, so the fingerprint no longer matches and
 *     every link issued before the change is dead, including a second copy of the same
 *     one.
 *
 * That makes single use a property of the data rather than of a store that can lose a
 * row. The cost is that two reset requests in a row both work until one is used; both
 * point at the same account, and the first one to arrive retires the other.
 */
export type EmailTokenPurpose = 'verify-email' | 'reset-password';

export interface EmailTokenClaims {
  purpose: EmailTokenPurpose;
  userId: string;
  /** The address the link was issued for. A confirmation refuses a changed address. */
  email: string;
  /** Reset only: what the password hash looked like when the link was issued. */
  fingerprint?: string;
  issuedAt: number;
  expiresAt: number;
}

export type EmailTokenRejection = 'malformed' | 'bad-signature' | 'wrong-purpose' | 'expired';

export type EmailTokenCheck =
  { ok: true; claims: EmailTokenClaims } | { ok: false; reason: EmailTokenRejection };

const VERSION = 'v1';

/** A short, non-reversible fingerprint of the stored password hash. */
export function passwordFingerprint(passwordHash: string | null): string {
  return createHash('sha256')
    .update(passwordHash ?? 'none')
    .digest('hex')
    .slice(0, 16);
}

export function signEmailToken(secret: string, claims: EmailTokenClaims): string {
  const payload = Buffer.from(JSON.stringify(claims), 'utf8').toString('base64url');
  return `${VERSION}.${payload}.${mac(secret, payload)}`;
}

export function verifyEmailToken(
  secret: string,
  token: string,
  purpose: EmailTokenPurpose,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): EmailTokenCheck {
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== VERSION) return { ok: false, reason: 'malformed' };
  const [, payload, signature] = parts;
  const expected = mac(secret, payload);
  if (signature.length !== expected.length) return { ok: false, reason: 'bad-signature' };
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return { ok: false, reason: 'bad-signature' };
  }
  const claims = parseClaims(payload);
  if (!claims) return { ok: false, reason: 'malformed' };
  if (claims.purpose !== purpose) return { ok: false, reason: 'wrong-purpose' };
  if (claims.expiresAt <= nowSeconds) return { ok: false, reason: 'expired' };
  return { ok: true, claims };
}

function mac(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(`${VERSION}.${payload}`).digest('base64url');
}

function parseClaims(payload: string): EmailTokenClaims | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const claims = parsed as Partial<EmailTokenClaims>;
  const valid =
    (claims.purpose === 'verify-email' || claims.purpose === 'reset-password') &&
    typeof claims.userId === 'string' &&
    claims.userId.length > 0 &&
    typeof claims.email === 'string' &&
    typeof claims.issuedAt === 'number' &&
    typeof claims.expiresAt === 'number' &&
    (claims.fingerprint === undefined || typeof claims.fingerprint === 'string');
  return valid ? (claims as EmailTokenClaims) : null;
}
