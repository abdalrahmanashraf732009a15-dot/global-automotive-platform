/**
 * Penalties UI rules (admin issue/list/revoke + the user's own list).
 *
 * The web mirrors the API DTOs (apps/api/src/moderation/moderation.dto.ts)
 * so a moderator is told before the round trip, and labels a penalty's
 * status the way the API enforces it. These tests pin that mirror, the
 * error-code mapping the pages render, and that every message key the two
 * penalties surfaces use exists in both locales.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/penalties.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  PENALTY_DEFAULT_DAYS,
  buildCreatePenaltyPayload,
  isUuid,
  isValidRevokeReason,
  penaltyErrorKey,
  penaltyStatus,
} from '../src/lib/penalties.ts';

const USER = '123e4567-e89b-12d3-a456-426614174000';
const NOW = new Date('2026-12-31T12:00:00Z');
const window_ = (over: Partial<Parameters<typeof penaltyStatus>[0]> = {}) => ({
  starts_at: '2026-12-01T00:00:00Z',
  expires_at: '2027-01-30T00:00:00Z',
  revoked_at: null,
  ...over,
});

test('penaltyStatus mirrors the API enforcement window', () => {
  assert.equal(penaltyStatus(window_(), NOW), 'active');
  assert.equal(penaltyStatus(window_({ expires_at: null }), NOW), 'active', 'permanent ban');
  assert.equal(penaltyStatus(window_({ expires_at: '2026-12-31T12:00:00Z' }), NOW), 'expired');
  assert.equal(penaltyStatus(window_({ revoked_at: '2026-12-15T00:00:00Z' }), NOW), 'revoked');
  assert.equal(penaltyStatus(window_({ starts_at: '2027-01-05T00:00:00Z' }), NOW), 'scheduled');
  assert.equal(
    penaltyStatus(
      window_({ revoked_at: '2026-12-15T00:00:00Z', expires_at: '2026-12-20T00:00:00Z' }),
      NOW,
    ),
    'revoked',
    'revoked wins over expired, as the API list filters do',
  );
});

test('issue payload validation mirrors CreatePenaltyDto', () => {
  assert.deepEqual(
    buildCreatePenaltyPayload({ userId: USER, level: 'warn', reason: ' spam ', durationDays: '' }),
    { ok: true, payload: { userId: USER, level: 'warn', reason: 'spam' } },
    'empty duration omits the field so the API level default applies',
  );
  assert.deepEqual(
    buildCreatePenaltyPayload({
      userId: USER,
      level: 'ban',
      reason: 'repeat abuse',
      durationDays: '90',
    }),
    { ok: true, payload: { userId: USER, level: 'ban', reason: 'repeat abuse', durationDays: 90 } },
  );
  const bad = (form: Parameters<typeof buildCreatePenaltyPayload>[0]) =>
    buildCreatePenaltyPayload(form);
  assert.deepEqual(bad({ userId: 'not-a-uuid', level: 'warn', reason: 'spam', durationDays: '' }), {
    ok: false,
    error: 'userId',
  });
  assert.deepEqual(bad({ userId: USER, level: 'mute', reason: 'spam', durationDays: '' }), {
    ok: false,
    error: 'level',
  });
  assert.deepEqual(bad({ userId: USER, level: 'warn', reason: 'x', durationDays: '' }), {
    ok: false,
    error: 'reason',
  });
  assert.deepEqual(
    bad({ userId: USER, level: 'warn', reason: 'y'.repeat(501), durationDays: '' }),
    { ok: false, error: 'reason' },
  );
  for (const durationDays of ['0', '-3', '1.5', '3651', 'abc'])
    assert.deepEqual(
      bad({ userId: USER, level: 'suspend', reason: 'spam', durationDays }),
      { ok: false, error: 'durationDays' },
      durationDays,
    );
  assert.equal(PENALTY_DEFAULT_DAYS.warn, 30);
  assert.equal(PENALTY_DEFAULT_DAYS.suspend, 7);
  assert.equal(PENALTY_DEFAULT_DAYS.ban, null);
});

test('uuid and revoke-reason checks', () => {
  assert.equal(isUuid(USER), true);
  assert.equal(isUuid(` ${USER} `), true);
  assert.equal(isUuid('123e4567e89b12d3a456426614174000'), false);
  assert.equal(isValidRevokeReason('appeal accepted'), true);
  assert.equal(isValidRevokeReason('no'), false);
  assert.equal(isValidRevokeReason('z'.repeat(501)), false);
});

test('error mapping keeps forbidden distinct from a generic failure', () => {
  assert.equal(penaltyErrorKey(401), 'forbidden');
  assert.equal(penaltyErrorKey(403), 'forbidden');
  assert.equal(penaltyErrorKey(400, 'SELF_PENALTY'), 'selfPenalty');
  assert.equal(penaltyErrorKey(404, 'USER_NOT_FOUND'), 'userNotFound');
  assert.equal(penaltyErrorKey(404, 'PENALTY_NOT_FOUND'), 'penaltyNotFound');
  assert.equal(penaltyErrorKey(400, 'INVALID_TRANSITION'), 'transition');
  assert.equal(penaltyErrorKey(500), 'save');
  assert.equal(penaltyErrorKey(400, 'SOMETHING_ELSE'), 'save');
});

test('every penalties message key resolves in both locales', () => {
  const load = (locale: string) =>
    JSON.parse(
      readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8'),
    ) as Record<string, unknown>;
  const messages = { en: load('en'), ar: load('ar') };
  const get = (doc: unknown, path: string) =>
    path
      .split('.')
      .reduce<unknown>((o, s) => (o == null ? o : (o as Record<string, unknown>)[s]), doc);
  const flatten = (node: unknown, prefix: string, out: string[] = []): string[] => {
    if (node && typeof node === 'object' && !Array.isArray(node)) {
      for (const [k, v] of Object.entries(node)) flatten(v, `${prefix}.${k}`, out);
    } else out.push(prefix);
    return out;
  };
  for (const ns of ['admin.penalties', 'penalties']) {
    const enKeys = flatten(get(messages.en, ns), ns).sort();
    const arKeys = flatten(get(messages.ar, ns), ns).sort();
    assert.ok(enKeys.length > 20, `${ns} should carry the full surface`);
    assert.deepEqual(arKeys, enKeys, `${ns} keys must match across locales`);
    for (const key of enKeys) {
      assert.equal(typeof get(messages.en, key), 'string', key);
      assert.ok((get(messages.ar, key) as string).length > 0, key);
    }
  }
  for (const key of ['admin.nav.penalties', 'admin.moderation.penalizeAuthor']) {
    assert.equal(typeof get(messages.en, key), 'string', key);
    assert.equal(typeof get(messages.ar, key), 'string', key);
  }
});
