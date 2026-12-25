import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveDisplayDbUrl } from '../src/lib/image-display-db-url.ts';

const PREVIEW = 'postgresql://preview-user@preview-host:5432/preview_db';
const PRODUCTION = 'postgresql://prod-user@prod-host:5432/prod_db';

test('preview mode with the preview name reads the preview database', () => {
  const decision = resolveDisplayDbUrl({
    GAP_PHASE: 'preview',
    VERCEL_ENV: 'preview',
    PREVIEW_DATABASE_URL: PREVIEW,
  });
  assert.deepEqual(decision, { ok: true, url: PREVIEW, source: 'preview' });
});

test('production with the production name reads the production database', () => {
  const decision = resolveDisplayDbUrl({
    GAP_PHASE: 'public',
    VERCEL_ENV: 'production',
    DATABASE_URL: PRODUCTION,
  });
  assert.deepEqual(decision, { ok: true, url: PRODUCTION, source: 'production' });
});

test('preview mode with no preview name fails closed', () => {
  const decision = resolveDisplayDbUrl({ GAP_PHASE: 'preview', VERCEL_ENV: 'preview' });
  assert.equal(decision.ok, false);
  assert.match(decision.ok === false ? decision.reason : '', /without PREVIEW_DATABASE_URL/);
});

test('preview mode carrying both names fails closed', () => {
  const decision = resolveDisplayDbUrl({
    GAP_PHASE: 'preview',
    VERCEL_ENV: 'preview',
    PREVIEW_DATABASE_URL: PREVIEW,
    DATABASE_URL: PRODUCTION,
  });
  assert.equal(decision.ok, false);
  assert.match(decision.ok === false ? decision.reason : '', /preview mode with DATABASE_URL set/);
});

test('outside preview, both names fail closed too', () => {
  const decision = resolveDisplayDbUrl({
    GAP_PHASE: 'private',
    PREVIEW_DATABASE_URL: PREVIEW,
    DATABASE_URL: PRODUCTION,
  });
  assert.equal(decision.ok, false);
});

test('a preview name alone outside preview mode fails closed', () => {
  const decision = resolveDisplayDbUrl({ PREVIEW_DATABASE_URL: PREVIEW });
  assert.equal(decision.ok, false);
});

test('nothing configured fails closed', () => {
  assert.equal(resolveDisplayDbUrl({}).ok, false);
  assert.equal(resolveDisplayDbUrl({ DATABASE_URL: '   ' }).ok, false);
});
