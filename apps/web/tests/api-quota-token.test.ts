import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  QUOTA_TOKEN_HEADER,
  isQuotaProvenPath,
  quotaTokenHeaders,
} from '../src/lib/api-quota-token.ts';

/**
 * The web tier's proof on the API's quota reads.
 *
 * The site renders server-side, so one page render fans out into several API calls from the
 * web server's own address. Without the proof those calls are counted against whatever
 * address the render leaves from, which on a shared IP is the refusal the rate-limit order
 * names. `/search` is the one that was missing: the search page renders server-side exactly
 * like the catalogue, and its calls were going out unproven.
 */

const ENV = { API_QUOTA_TOKEN: 'the-web-tiers-token' };

test('all eight quota reads are proven', () => {
  for (const path of [
    '/vehicles',
    '/vehicles/2f3a1c',
    '/catalogue/facets',
    '/search',
    '/parts',
    '/parts/brake-pad',
    '/part-brands',
    '/part-categories',
  ]) {
    assert.equal(isQuotaProvenPath(path), true, path);
    assert.deepEqual(quotaTokenHeaders(path, ENV, false), {
      [QUOTA_TOKEN_HEADER]: 'the-web-tiers-token',
    });
  }
});

test('a query string does not change the decision, and a trailing slash is ignored', () => {
  assert.deepEqual(quotaTokenHeaders('/search?q=%D8%A8%D9%8A-%D8%A7%D9%85', ENV, false), {
    [QUOTA_TOKEN_HEADER]: 'the-web-tiers-token',
  });
  assert.deepEqual(quotaTokenHeaders('/vehicles?make=Toyota&take=24', ENV, false), {
    [QUOTA_TOKEN_HEADER]: 'the-web-tiers-token',
  });
  assert.equal(isQuotaProvenPath('/vehicles/'), true);
});

test('a route outside the quota is never proven, even when it looks close', () => {
  for (const path of [
    '/studio/models/m1/camera-presets',
    '/searchx',
    '/vehicles/2f3a1c/parts',
    '/admin/review/vehicles/1/approve',
    '/health',
    '/auth/login',
  ]) {
    assert.equal(isQuotaProvenPath(path), false, path);
    assert.deepEqual(quotaTokenHeaders(path, ENV, false), {}, path);
  }
});

test('the token never reaches the browser, and an unconfigured deployment sends none', () => {
  assert.deepEqual(quotaTokenHeaders('/vehicles', ENV, true), {});
  assert.deepEqual(quotaTokenHeaders('/vehicles', {}, false), {});
  assert.deepEqual(quotaTokenHeaders('/vehicles', { API_QUOTA_TOKEN: '   ' }, false), {});
});
