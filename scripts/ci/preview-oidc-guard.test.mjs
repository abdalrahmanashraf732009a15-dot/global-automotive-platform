import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  OIDC_AUDIENCE,
  OIDC_ISSUER,
  classifyDatabaseUrl,
  decodeTokenPayload,
  guardPreviewMigration,
  verifyOidcClaims,
} from './preview-oidc-guard.mjs';

const NOW = Date.UTC(2026, 11, 25, 21, 0, 0);
const REPO = 'abdalrahmanashraf732009a15-dot/global-automotive-platform';

function token(overrides = {}) {
  const payload = {
    iss: OIDC_ISSUER,
    aud: OIDC_AUDIENCE,
    repository: REPO,
    event: 'workflow_dispatch',
    ref: 'refs/heads/feat/vision-phase-a',
    exp: Math.floor(NOW / 1000) + 300,
    workflow: 'Preview migrate',
    ...overrides,
  };
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  return `${b64({ alg: 'RS256' })}.${b64(payload)}.signature`;
}

test('a hand-started run on the integration branch passes', () => {
  const claims = decodeTokenPayload(token());
  const result = verifyOidcClaims(claims, { repository: REPO, now: NOW, workflow: 'Preview migrate' });
  assert.deepEqual(result, { ok: true, reasons: [] });
});

test('a push-triggered run is refused', () => {
  const claims = decodeTokenPayload(token({ event: 'push' }));
  const result = verifyOidcClaims(claims, { repository: REPO, now: NOW });
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /event is "push"/);
});

test('another repository is refused', () => {
  const claims = decodeTokenPayload(token({ repository: 'someone/else' }));
  const result = verifyOidcClaims(claims, { repository: REPO, now: NOW });
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /repository is "someone\/else"/);
});

test('another audience is refused', () => {
  const claims = decodeTokenPayload(token({ aud: 'something-else' }));
  const result = verifyOidcClaims(claims, { repository: REPO, now: NOW });
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /audience/);
});

test('an expired token is refused', () => {
  const claims = decodeTokenPayload(token({ exp: Math.floor(NOW / 1000) - 120 }));
  const result = verifyOidcClaims(claims, { repository: REPO, now: NOW });
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /expired/);
});

test('a token with no exp is refused', () => {
  const claims = decodeTokenPayload(token({ exp: undefined }));
  const result = verifyOidcClaims(claims, { repository: REPO, now: NOW });
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /no exp claim/);
});

test('a ref outside the allowlist is refused', () => {
  const claims = decodeTokenPayload(token({ ref: 'refs/heads/main' }));
  const result = verifyOidcClaims(claims, { repository: REPO, now: NOW });
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /ref is "refs\/heads\/main"/);
});

test('an undecodable token yields no claims', () => {
  assert.equal(decodeTokenPayload('not-a-jwt'), null);
  assert.equal(decodeTokenPayload('a.b'), null);
  const result = verifyOidcClaims(null, { repository: REPO, now: NOW });
  assert.equal(result.ok, false);
});

test('database classification: preview, production, local, unparseable', () => {
  const productionHosts = ['db.prod.example.com'];
  assert.equal(classifyDatabaseUrl('postgresql://u:p@preview-1.internal:5432/db').kind, 'preview');
  assert.equal(classifyDatabaseUrl('postgresql://u:p@db.prod.example.com:5432/db', { productionHosts }).kind, 'production');
  assert.equal(classifyDatabaseUrl('postgresql://u:p@shard.db.prod.example.com:5432/db', { productionHosts }).kind, 'production');
  assert.equal(classifyDatabaseUrl('postgresql://u:p@127.0.0.1:59999/db').kind, 'local');
  assert.equal(classifyDatabaseUrl('mysql://u:p@host/db').kind, 'unparseable');
  assert.equal(classifyDatabaseUrl('').kind, 'unparseable');
});

test('the guard refuses a production database even when everything else passes', () => {
  const result = guardPreviewMigration({
    claims: decodeTokenPayload(token()),
    repository: REPO,
    workflow: 'Preview migrate',
    databaseUrl: 'postgresql://u:p@db.prod.example.com:5432/db',
    productionHosts: ['db.prod.example.com'],
    confirm: 'migrate-preview',
    now: NOW,
  });
  assert.equal(result.ok, false);
  assert.equal(result.databaseKind, 'production');
  assert.match(result.reasons.join(' '), /database: the host matches a production database host/);
});

test('the guard refuses without the confirmation phrase', () => {
  const result = guardPreviewMigration({
    claims: decodeTokenPayload(token()),
    repository: REPO,
    workflow: 'Preview migrate',
    databaseUrl: 'postgresql://u:p@preview-1.internal:5432/db',
    productionHosts: [],
    confirm: '',
    now: NOW,
  });
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /confirmation/);
});

test('the guard passes only when every condition holds', () => {
  const result = guardPreviewMigration({
    claims: decodeTokenPayload(token()),
    repository: REPO,
    workflow: 'Preview migrate',
    databaseUrl: 'postgresql://u:p@preview-1.internal:5432/db',
    productionHosts: ['db.prod.example.com'],
    confirm: 'migrate-preview',
    now: NOW,
  });
  assert.equal(result.ok, true);
  assert.equal(result.databaseHost, 'preview-1.internal');
  assert.deepEqual(result.reasons, []);
});
