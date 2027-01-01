import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  TRUSTED_OIDC_HEADER,
  apiRequestPolicy,
  authorizedApiFetch,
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

/** A fetch stand-in that records exactly what went out, and answers with what it is told. */
function recorder(response: Response = new Response('ok', { status: 200 })) {
  const calls: { url: string; init: RequestInit }[] = [];
  const impl = (async (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    return response;
  }) as unknown as typeof fetch;
  return { calls, impl };
}

test('a preview call with no token goes out with no credential and no second request', async () => {
  const { calls, impl } = recorder();
  let tokenCalls = 0;
  await authorizedApiFetch(
    API_URL,
    {},
    {
      env: PREVIEW_ENV,
      getToken: async () => {
        tokenCalls += 1;
        return null;
      },
      fetchImpl: impl,
    },
  );
  assert.equal(calls.length, 1, 'exactly one request, no fallback');
  assert.equal(tokenCalls, 1);
  assert.equal(calls[0].url, API_URL);
  const sent = (calls[0].init.headers ?? {}) as Record<string, string>;
  assert.equal(TRUSTED_OIDC_HEADER in sent, false, 'no credential was attached');
  assert.equal(calls[0].init.redirect, 'manual');
});

test('a preview call with a token sends it, once, to the configured origin', async () => {
  const { calls, impl } = recorder();
  await authorizedApiFetch(
    API_URL,
    {},
    { env: PREVIEW_ENV, getToken: async () => 'tok', fetchImpl: impl },
  );
  assert.equal(calls.length, 1);
  assert.equal((calls[0].init.headers as Record<string, string>)[TRUSTED_OIDC_HEADER], 'tok');
});

test('a preview call to a foreign origin sends no credential', async () => {
  const { calls, impl } = recorder();
  await authorizedApiFetch(
    'https://elsewhere.example/x',
    {},
    {
      env: PREVIEW_ENV,
      getToken: async () => 'tok',
      fetchImpl: impl,
    },
  );
  assert.equal(
    TRUSTED_OIDC_HEADER in ((calls[0].init.headers ?? {}) as Record<string, string>),
    false,
  );
});

test('a redirect answer is returned, not followed, so the credential cannot travel', async () => {
  const redirect = new Response(null, {
    status: 302,
    headers: { location: 'https://elsewhere.example/' },
  });
  const { calls, impl } = recorder(redirect);
  const res = await authorizedApiFetch(
    API_URL,
    {},
    { env: PREVIEW_ENV, getToken: async () => 'tok', fetchImpl: impl },
  );
  assert.equal(res.status, 302);
  assert.equal(calls.length, 1, 'the redirect was not followed');
  assert.equal(calls[0].init.redirect, 'manual');
});

test('production keeps the old call shape: no credential, no redirect option', async () => {
  const { calls, impl } = recorder();
  await authorizedApiFetch(
    'https://api.example/api/v1/vehicles',
    {},
    {
      env: PRODUCTION_ENV,
      getToken: async () => 'tok',
      fetchImpl: impl,
    },
  );
  assert.equal(
    TRUSTED_OIDC_HEADER in ((calls[0].init.headers ?? {}) as Record<string, string>),
    false,
  );
  assert.equal(calls[0].init.redirect, undefined);
});

test('every server route that attaches the token also sets the redirect policy', () => {
  // authorizedApiFetch is the one wrapper that pairs the header with
  // redirect:'manual' in preview. A route hand-rolling fetch +
  // trustedSourceHeaders would follow a 307 and resend the token (and, on
  // login/register, the credentials) to the redirect target.
  const root = new URL('../src/app/api/', import.meta.url).pathname;
  const offenders: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.ts')) {
        const source = readFileSync(path, 'utf8');
        if (source.includes('trustedSourceHeaders')) offenders.push(path);
      }
    }
  };
  walk(root);
  assert.deepEqual(offenders, []);
});
