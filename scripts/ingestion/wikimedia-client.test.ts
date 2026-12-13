import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isReusableLicense } from './wikimedia-client.js';

test('accepts the licences the project can use', () => {
  for (const license of ['CC0', 'CC BY 4.0', 'CC BY-SA 4.0', 'Public domain', 'PD-USGov']) {
    assert.equal(isReusableLicense(license), true, license);
  }
});

test('refuses non-commercial, no-derivative and unknown licences', () => {
  for (const license of [
    'CC BY-NC 4.0',
    'CC BY-ND 4.0',
    'CC BY-NC-SA 4.0',
    'All rights reserved',
    'unknown',
  ]) {
    assert.equal(isReusableLicense(license), false, license);
  }
});
