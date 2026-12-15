import { createHmac } from 'node:crypto';
import {
  EmailTokenClaims,
  passwordFingerprint,
  signEmailToken,
  verifyEmailToken,
} from './email.tokens';

const SECRET = 'test-link-secret-test-link-secret-0123456789';
const NOW = 1_800_000_000;

function claims(over: Partial<EmailTokenClaims> = {}): EmailTokenClaims {
  return {
    purpose: 'verify-email',
    userId: 'user-1',
    email: 'driver@example.com',
    issuedAt: NOW,
    expiresAt: NOW + 3600,
    ...over,
  };
}

describe('email one-time links', () => {
  it('round-trips the claims it was given', () => {
    const token = signEmailToken(SECRET, claims());
    const checked = verifyEmailToken(SECRET, token, 'verify-email', NOW);
    expect(checked).toEqual({ ok: true, claims: claims() });
  });

  it('refuses a link signed with another key', () => {
    const token = signEmailToken(SECRET, claims());
    const other = 'another-secret-another-secret-0123456789';
    expect(verifyEmailToken(other, token, 'verify-email', NOW)).toEqual({
      ok: false,
      reason: 'bad-signature',
    });
  });

  it('refuses a payload that was edited after signing', () => {
    const token = signEmailToken(SECRET, claims());
    const [version, , signature] = token.split('.');
    const forged = Buffer.from(JSON.stringify(claims({ userId: 'someone-else' })), 'utf8').toString(
      'base64url',
    );
    expect(
      verifyEmailToken(SECRET, `${version}.${forged}.${signature}`, 'verify-email', NOW),
    ).toEqual({ ok: false, reason: 'bad-signature' });
  });

  it('refuses a confirmation link presented as a reset link', () => {
    const token = signEmailToken(SECRET, claims());
    expect(verifyEmailToken(SECRET, token, 'reset-password', NOW)).toEqual({
      ok: false,
      reason: 'wrong-purpose',
    });
  });

  it('refuses a link at its expiry second', () => {
    const token = signEmailToken(SECRET, claims({ expiresAt: NOW }));
    expect(verifyEmailToken(SECRET, token, 'verify-email', NOW)).toEqual({
      ok: false,
      reason: 'expired',
    });
  });

  it.each([
    ['empty', ''],
    ['no signature', 'v1.abc'],
    ['wrong version', 'v2.abc.def'],
    ['not a token at all', 'not-a-token'],
  ])('refuses a malformed token (%s)', (_label, token) => {
    expect(verifyEmailToken(SECRET, token, 'verify-email', NOW)).toEqual({
      ok: false,
      reason: 'malformed',
    });
  });

  it('refuses a correctly signed payload that is not a claim set', () => {
    const payload = Buffer.from(JSON.stringify({ hello: 'world' }), 'utf8').toString('base64url');
    const signature = createHmac('sha256', SECRET).update(`v1.${payload}`).digest('base64url');
    expect(verifyEmailToken(SECRET, `v1.${payload}.${signature}`, 'verify-email', NOW)).toEqual({
      ok: false,
      reason: 'malformed',
    });
  });

  it('fingerprints a password hash without revealing it', () => {
    const hash = '$argon2id$v=19$m=19456,t=2,p=1$c2FsdA$aGFzaA';
    const print = passwordFingerprint(hash);
    expect(print).toHaveLength(16);
    expect(print).not.toContain('argon2');
    expect(passwordFingerprint(hash)).toBe(print);
    expect(passwordFingerprint(null)).not.toBe(print);
  });
});
