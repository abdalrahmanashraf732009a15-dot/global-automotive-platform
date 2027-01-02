import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign as cryptoSign } from 'node:crypto';
import {
  OIDC_AUDIENCE,
  OIDC_ISSUER,
  classifyDatabaseUrl,
  decodeJwt,
  guardPreviewMigration,
  verifyOidcClaims,
  verifyOidcToken,
  verifySignature,
} from './preview-oidc-guard.mjs';

const NOW = Date.UTC(2026, 11, 25, 21, 0, 0);
const REPO = 'abdalrahmanashraf732009a15-dot/global-automotive-platform';
const REPO_ID = '123456789';
const PREVIEW_HOST = 'preview-db.internal';
const PREVIEW_IDENTITY = `${PREVIEW_HOST}:5432/db`;
const PROD_HOST = 'prod-db.internal';

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'test-key-1', alg: 'RS256', use: 'sig' };
const jwks = { keys: [jwk] };

function makeToken(overrides = {}, headerOverrides = {}, signingKey = privateKey) {
  const payload = {
    iss: OIDC_ISSUER,
    aud: OIDC_AUDIENCE,
    sub: `repo:${REPO}:environment:preview`,
    repository: REPO,
    repository_id: REPO_ID,
    event_name: 'workflow_dispatch',
    ref: 'refs/heads/feat/vision-phase-a',
    sha: '9a84d8bbc2124c6f888ad8ece33eedb45e44c067',
    environment: 'preview',
    workflow: 'Preview migrate',
    exp: Math.floor(NOW / 1000) + 300,
    ...overrides,
  };
  const header = { alg: 'RS256', kid: 'test-key-1', typ: 'JWT', ...headerOverrides };
  const h = Buffer.from(JSON.stringify(header)).toString('base64url');
  const p = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signingInput = `${h}.${p}`;
  const signature = cryptoSign('RSA-SHA256', Buffer.from(signingInput), signingKey).toString(
    'base64url',
  );
  return `${signingInput}.${signature}`;
}

const expected = {
  repository: REPO,
  repositoryId: REPO_ID,
  sub: `repo:${REPO}:environment:preview`,
  environment: 'preview',
  sha: '9a84d8bbc2124c6f888ad8ece33eedb45e44c067',
  workflow: 'Preview migrate',
  now: NOW,
};

test('a token signed by the JWKS key with matching claims passes', () => {
  const result = verifyOidcToken(makeToken(), jwks, expected);
  assert.deepEqual(result.reasons, []);
  assert.equal(result.ok, true);
});

test('the signature is actually checked: a changed payload fails', () => {
  const token = makeToken();
  const [h, , s] = token.split('.');
  const tampered = Buffer.from(
    JSON.stringify({ ...JSON.parse(Buffer.from(h, 'base64url').toString()), alg: 'RS256' }),
  ).toString('base64url');
  const forgedPayload = Buffer.from(
    JSON.stringify({ iss: OIDC_ISSUER, aud: OIDC_AUDIENCE, repository: REPO }),
  ).toString('base64url');
  const result = verifyOidcToken(`${tampered}.${forgedPayload}.${s}`, jwks, expected);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /signature does not verify/);
});

test('a token signed by another key fails', () => {
  const other = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const result = verifyOidcToken(makeToken({}, {}, other.privateKey), jwks, expected);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /signature does not verify/);
});

test('alg other than RS256 is refused', () => {
  const jwt = decodeJwt(makeToken({}, { alg: 'HS256' }));
  const result = verifySignature(jwt, jwks);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /expected "RS256"/);
});

test('an unknown kid is refused', () => {
  const jwt = decodeJwt(makeToken({}, { kid: 'someone-else' }));
  const result = verifySignature(jwt, jwks);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /no JWKS key matches/);
});

test('an empty JWKS cannot verify anything', () => {
  const result = verifySignature(decodeJwt(makeToken()), { keys: [] });
  assert.equal(result.ok, false);
});

test('a push event is refused even when the signature is good', () => {
  const result = verifyOidcToken(makeToken({ event_name: 'push' }), jwks, expected);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /event_name is not one of workflow_dispatch/);
});

test('a different repository_id is refused', () => {
  const result = verifyOidcToken(makeToken({ repository_id: '999' }), jwks, expected);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /repository_id does not match/);
});

test('an unpinned repository_id is refused', () => {
  const claims = decodeJwt(makeToken()).payload;
  const result = verifyOidcClaims(claims, { ...expected, repositoryId: '' });
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /no expected repository_id/);
});

test('a sub for another environment is refused', () => {
  const result = verifyOidcToken(
    makeToken({ sub: `repo:${REPO}:ref:refs/heads/main` }),
    jwks,
    expected,
  );
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /sub does not match/);
});

test('a different sha is refused', () => {
  const result = verifyOidcToken(makeToken({ sha: 'f'.repeat(40) }), jwks, expected);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /sha does not match/);
});

test('a ref outside the allowlist is refused', () => {
  const result = verifyOidcToken(makeToken({ ref: 'refs/heads/main' }), jwks, expected);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /ref is not on the allowed list/);
});

test('an expired token is refused', () => {
  const result = verifyOidcToken(makeToken({ exp: Math.floor(NOW / 1000) - 120 }), jwks, expected);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /token expired/);
});

test('a token without exp is refused', () => {
  const result = verifyOidcToken(makeToken({ exp: undefined }), jwks, expected);
  assert.equal(result.ok, false);
  assert.match(result.reasons.join(' '), /no exp claim/);
});

test('the database allowlist accepts only its own hosts', () => {
  const allowedHosts = [PREVIEW_IDENTITY];
  assert.equal(
    classifyDatabaseUrl(`postgresql://u:p@${PREVIEW_HOST}:5432/db`, { allowedHosts }).ok,
    true,
  );
  assert.equal(
    classifyDatabaseUrl(`postgresql://u:p@${PROD_HOST}:5432/db`, { allowedHosts }).ok,
    false,
  );
  assert.equal(
    classifyDatabaseUrl('postgresql://u:p@something-else:5432/db', { allowedHosts }).ok,
    false,
  );
});

test('same host with another port or database, and bare-host entries, refuse', () => {
  const allowedHosts = [PREVIEW_IDENTITY];
  assert.equal(
    classifyDatabaseUrl(`postgresql://u:p@${PREVIEW_HOST}:6432/db`, { allowedHosts }).ok,
    false,
  );
  assert.equal(
    classifyDatabaseUrl(`postgresql://u:p@${PREVIEW_HOST}:5432/production`, { allowedHosts }).ok,
    false,
  );
  assert.equal(
    classifyDatabaseUrl(`postgresql://u:p@${PREVIEW_HOST}:5432/db`, {
      allowedHosts: [PREVIEW_HOST],
    }).ok,
    false,
  );
});

test('query parameters cannot override the allowlisted preview host', () => {
  const allowedHosts = [PREVIEW_IDENTITY];
  for (const query of ['host=prod-db.internal', 'hostaddr=10.0.0.1', 'port=6432', 'service=prod']) {
    assert.equal(
      classifyDatabaseUrl(`postgresql://u:p@${PREVIEW_HOST}:5432/db?${query}`, { allowedHosts }).ok,
      false,
      query,
    );
  }
  assert.equal(
    classifyDatabaseUrl(`postgresql://u:p@${PREVIEW_HOST}:5432/db?sslmode=require`, {
      allowedHosts,
    }).ok,
    true,
  );
});

test('an empty allowlist refuses every host, including a plausible preview host', () => {
  const verdict = classifyDatabaseUrl(`postgresql://u:p@${PREVIEW_HOST}:5432/db`, {
    allowedHosts: [],
  });
  assert.equal(verdict.ok, false);
  assert.match(verdict.reason, /no preview host allowlist/);
});

test('a local host and a non-postgres scheme are refused', () => {
  const allowedHosts = [PREVIEW_IDENTITY];
  assert.equal(
    classifyDatabaseUrl('postgresql://u:p@127.0.0.1:59999/db', { allowedHosts }).ok,
    false,
  );
  assert.equal(
    classifyDatabaseUrl('mysql://u:p@preview-db.internal/db', { allowedHosts }).ok,
    false,
  );
  assert.equal(classifyDatabaseUrl('', { allowedHosts }).ok, false);
});

test('a refusal never repeats the host back', () => {
  const verdict = classifyDatabaseUrl(`postgresql://u:p@${PROD_HOST}:5432/db`, {
    allowedHosts: [PREVIEW_IDENTITY],
  });
  assert.equal(verdict.ok, false);
  assert.equal(verdict.reason.includes(PROD_HOST), false);
  assert.equal(verdict.reason.includes('prod-db'), false);
});

test('the guard needs the token, the allowlist and the confirmation together', () => {
  const good = guardPreviewMigration({
    token: makeToken(),
    jwks,
    expected,
    databaseUrl: `postgresql://u:p@${PREVIEW_HOST}:5432/db`,
    allowedHosts: [PREVIEW_IDENTITY],
    confirm: 'migrate-preview',
  });
  assert.equal(good.ok, true);

  const noConfirm = guardPreviewMigration({
    token: makeToken(),
    jwks,
    expected,
    databaseUrl: `postgresql://u:p@${PREVIEW_HOST}:5432/db`,
    allowedHosts: [PREVIEW_IDENTITY],
    confirm: '',
  });
  assert.equal(noConfirm.ok, false);
  assert.match(noConfirm.reasons.join(' '), /not confirmed/);

  const badDb = guardPreviewMigration({
    token: makeToken(),
    jwks,
    expected,
    databaseUrl: `postgresql://u:p@${PROD_HOST}:5432/db`,
    allowedHosts: [PREVIEW_IDENTITY],
    confirm: 'migrate-preview',
  });
  assert.equal(badDb.ok, false);
  assert.match(
    badDb.reasons.join(' '),
    /database: the database identity is not on the preview allowlist/,
  );
});
