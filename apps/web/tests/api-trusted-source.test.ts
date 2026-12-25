import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TRUSTED_OIDC_HEADER, trustedSourceHeaders } from '../src/lib/api-trusted-source.ts';

const PREVIEW_ENV = { GAP_PHASE: 'preview', VERCEL_ENV: 'preview' };
const PRODUCTION_ENV = { GAP_PHASE: 'public', VERCEL_ENV: 'production' };

test('a preview server call carries the OIDC header', async () => {
  const headers = await trustedSourceHeaders(PREVIEW_ENV, async () => 'oidc-token-value');
  assert.deepEqual(headers, { [TRUSTED_OIDC_HEADER]: 'oidc-token-value' });
});

test('a production server call carries no header', async () => {
  let asked = false;
  const headers = await trustedSourceHeaders(PRODUCTION_ENV, async () => {
    asked = true;
    return 'oidc-token-value';
  });
  assert.deepEqual(headers, {});
  assert.equal(asked, false, 'production must not even ask for a token');
});

test('a laptop carries no header', async () => {
  assert.deepEqual(await trustedSourceHeaders({ GAP_PHASE: 'private' }, async () => 'x'), {});
  assert.deepEqual(await trustedSourceHeaders({}, async () => 'x'), {});
});

test('preview mode with only one of the two markers is not a preview', async () => {
  assert.deepEqual(await trustedSourceHeaders({ GAP_PHASE: 'preview' }, async () => 'x'), {});
  assert.deepEqual(await trustedSourceHeaders({ VERCEL_ENV: 'preview' }, async () => 'x'), {});
});

test('no token means no header, not an empty one', async () => {
  assert.deepEqual(await trustedSourceHeaders(PREVIEW_ENV, async () => null), {});
  assert.deepEqual(await trustedSourceHeaders(PREVIEW_ENV, async () => undefined), {});
  assert.deepEqual(await trustedSourceHeaders(PREVIEW_ENV, async () => ''), {});
});

test('a failure to obtain a token is swallowed and carries no token text', async () => {
  const headers = await trustedSourceHeaders(PREVIEW_ENV, async () => {
    throw new Error('token endpoint refused');
  });
  assert.deepEqual(headers, {});
});

test('the header name is the one Deployment Protection reads', () => {
  assert.equal(TRUSTED_OIDC_HEADER, 'x-vercel-trusted-oidc-idp-token');
});
