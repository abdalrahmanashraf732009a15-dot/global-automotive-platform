import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isReusableLicense } from './wikimedia-client.js';

test('accepts the licences the project can use', () => {
  for (const license of ['CC0', 'CC BY 4.0', 'Public domain', 'PD-USGov']) {
    assert.equal(isReusableLicense(license), true, license);
  }
});

test('refuses non-commercial, no-derivative, ShareAlike and unknown licences', () => {
  for (const license of [
    'CC BY-NC 4.0',
    'CC BY-ND 4.0',
    'CC BY-NC-SA 4.0',
    // Order 018 (2026-12-14): ShareAlike is refused everywhere, including here.
    'CC BY-SA 4.0',
    'CC BY-SA',
    'All rights reserved',
    'unknown',
  ]) {
    assert.equal(isReusableLicense(license), false, license);
  }
});
