import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveDisplayDbUrl } from '../src/lib/image-display-db-url.ts';

const PREVIEW = 'postgresql://preview-user@preview-host:5432/preview_db';
const PRODUCTION = 'postgresql://prod-user@prod-host:5432/prod_db';

test('a preview deployment with the preview name reads the preview database', () => {
  const decision = resolveDisplayDbUrl({
    VERCEL_ENV: 'preview',
    GAP_PHASE: 'preview',
    PREVIEW_DATABASE_URL: PREVIEW,
  });
  assert.deepEqual(decision, { ok: true, url: PREVIEW, source: 'preview' });
});

test('a preview deployment with no phase value still reads the preview database', () => {
  const decision = resolveDisplayDbUrl({ VERCEL_ENV: 'preview', PREVIEW_DATABASE_URL: PREVIEW });
  assert.deepEqual(decision, { ok: true, url: PREVIEW, source: 'preview' });
});

test('a preview deployment with a stale phase value still reads the preview database', () => {
  const decision = resolveDisplayDbUrl({
    VERCEL_ENV: 'preview',
    GAP_PHASE: 'public',
    PREVIEW_DATABASE_URL: PREVIEW,
  });
  assert.deepEqual(decision, { ok: true, url: PREVIEW, source: 'preview' });
});

test('a preview deployment with no preview name fails closed, whatever the phase says', () => {
  for (const phase of [undefined, 'preview', 'public', 'private']) {
    const decision = resolveDisplayDbUrl({ VERCEL_ENV: 'preview', GAP_PHASE: phase });
    assert.equal(decision.ok, false, `phase ${phase}`);
  }
});

test('a preview deployment carrying the production name fails closed', () => {
  const decision = resolveDisplayDbUrl({
    VERCEL_ENV: 'preview',
    GAP_PHASE: 'preview',
    PREVIEW_DATABASE_URL: PREVIEW,
    DATABASE_URL: PRODUCTION,
  });
  assert.equal(decision.ok, false);
  assert.match(decision.ok === false ? decision.reason : '', /carries DATABASE_URL/);
});

test('production with the existing name behaves exactly as before', () => {
  const decision = resolveDisplayDbUrl({ VERCEL_ENV: 'production', DATABASE_URL: PRODUCTION });
  assert.deepEqual(decision, { ok: true, url: PRODUCTION, source: 'production' });
});

test('production with a second name present still uses the existing name', () => {
  const decision = resolveDisplayDbUrl({
    VERCEL_ENV: 'production',
    DATABASE_URL: PRODUCTION,
    PREVIEW_DATABASE_URL: PREVIEW,
  });
  assert.deepEqual(decision, { ok: true, url: PRODUCTION, source: 'production' });
});

test('a laptop with the existing name reads it', () => {
  const decision = resolveDisplayDbUrl({ DATABASE_URL: PRODUCTION });
  assert.deepEqual(decision, { ok: true, url: PRODUCTION, source: 'production' });
});

test('a preview name alone outside a preview deployment fails closed', () => {
  assert.equal(resolveDisplayDbUrl({ PREVIEW_DATABASE_URL: PREVIEW }).ok, false);
  assert.equal(
    resolveDisplayDbUrl({ VERCEL_ENV: 'production', PREVIEW_DATABASE_URL: PREVIEW }).ok,
    false,
  );
});

test('nothing configured fails closed', () => {
  assert.equal(resolveDisplayDbUrl({}).ok, false);
  assert.equal(resolveDisplayDbUrl({ DATABASE_URL: '   ' }).ok, false);
});
