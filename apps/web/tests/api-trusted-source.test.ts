import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  TRUSTED_OIDC_HEADER,
  apiRequestPolicy,
  isConfiguredApiDestination,
  trustedSourceHeaders,
} from '../src/lib/api-trusted-source.ts';

const PREVIEW_ENV = { VERCEL_ENV: 'preview', API_URL: 'https://api-preview.example' };
const PRODUCTION_ENV = { VERCEL_ENV: 'production', API_URL: 'https://api.example' };
const API_URL = 'https://api-preview.example/api/v1/vehicles';

test('a preview call to the configured API origin carries the token', async () => {
  const headers = await trustedSourceHeaders(API_URL, PREVIEW_ENV, async () => 'oidc-token-value');
  assert.deepEqual(headers, { [TRUSTED_OIDC_HEADER]: 'oidc-token-value' });
});

test('a preview call to any other origin carries no token', async () => {
  for (const url of [
    'https://api.example/api/v1/vehicles',
    'https://evil.example/api/v1/vehicles',
    'http://api-preview.example/api/v1/vehicles',
    'not-a-url',
  ]) {
    let asked = false;
    const headers = await trustedSourceHeaders(url, PREVIEW_ENV, async () => {
      asked = true;
      return 'oidc-token-value';
    });
    assert.deepEqual(headers, {}, url);
    assert.equal(asked, false, `token was requested for ${url}`);
  }
});

test('production never attaches the token, even to its own API', async () => {
  let asked = false;
  const headers = await trustedSourceHeaders(
    'https://api.example/api/v1/vehicles',
    PRODUCTION_ENV,
    async () => {
      asked = true;
      return 'oidc-token-value';
    },
  );
  assert.deepEqual(headers, {});
  assert.equal(asked, false);
});

test('a laptop never attaches the token', async () => {
  assert.deepEqual(
    await trustedSourceHeaders('http://localhost:4000/api/v1/x', {}, async () => 't'),
    {},
  );
});

test('no token means no header', async () => {
  assert.deepEqual(await trustedSourceHeaders(API_URL, PREVIEW_ENV, async () => null), {});
  assert.deepEqual(await trustedSourceHeaders(API_URL, PREVIEW_ENV, async () => ''), {});
});

test('a preview call with no token fails closed and takes no other path', async () => {
  let calls = 0;
  const headers = await trustedSourceHeaders(API_URL, PREVIEW_ENV, async () => {
    calls += 1;
    return null;
  });
  assert.deepEqual(headers, {});
  assert.equal(calls, 1, 'exactly one token attempt, and no fallback');
});

test('a token failure is swallowed and carries no token text', async () => {
  const headers = await trustedSourceHeaders(API_URL, PREVIEW_ENV, async () => {
    throw new Error('token endpoint refused');
  });
  assert.deepEqual(headers, {});
});

test('destination check compares origins, not prefixes', () => {
  assert.equal(isConfiguredApiDestination(API_URL, PREVIEW_ENV), true);
  assert.equal(
    isConfiguredApiDestination('https://api-preview.example.evil/api', PREVIEW_ENV),
    false,
  );
  assert.equal(
    isConfiguredApiDestination('https://api-preview.example@evil.example/api', PREVIEW_ENV),
    false,
  );
  assert.equal(
    isConfiguredApiDestination('https://api-preview.example:8443/api', PREVIEW_ENV),
    false,
  );
});

test('a preview request does not follow redirects; everywhere else keeps the old behaviour', () => {
  assert.deepEqual(apiRequestPolicy(PREVIEW_ENV), { redirect: 'manual' });
  assert.deepEqual(apiRequestPolicy(PRODUCTION_ENV), {});
  assert.deepEqual(apiRequestPolicy({}), {});
});

test('the header name is the one Deployment Protection reads', () => {
  assert.equal(TRUSTED_OIDC_HEADER, 'x-vercel-trusted-oidc-idp-token');
});
