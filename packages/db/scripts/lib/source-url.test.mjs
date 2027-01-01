import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evidenceUrlsArePublic, isPublicHttpsSourceUrl } from './source-url.mjs';

test('public https source documents pass', () => {
  assert.equal(isPublicHttpsSourceUrl('https://www.example.com/spec.pdf'), true);
  assert.equal(isPublicHttpsSourceUrl('https://[2606:4700:4700::1111]/spec'), true);
  assert.equal(isPublicHttpsSourceUrl('https://[::ffff:808:808]/spec'), true);
});

test('private and loopback hosts are refused, IPv6 included', () => {
  for (const url of [
    'https://127.0.0.1/spec',
    'https://10.0.0.5/spec',
    'https://[::1]/spec',
    'https://[::]/spec',
    'https://[fe80::1]/spec',
    'https://[fe90::1]/spec',
    'https://[fd00::1]/spec',
    'https://[ff02::1]/spec',
    'https://[2001:db8::1]/spec',
    'https://[::ffff:7f00:1]/spec',
    'https://[::ffff:127.0.0.1]/spec',
    'https://[64:ff9b::a9fe:a9fe]/spec',
    'https://localhost/spec',
  ]) {
    assert.equal(isPublicHttpsSourceUrl(url), false, url);
  }
});

test('signed URLs and non-https are refused', () => {
  assert.equal(isPublicHttpsSourceUrl('http://www.example.com/spec'), false);
  assert.equal(isPublicHttpsSourceUrl('https://www.example.com/spec?X-Amz-Signature=abc'), false);
  assert.equal(isPublicHttpsSourceUrl('https://www.example.com/spec#token=abc'), false);
  assert.equal(evidenceUrlsArePublic('see https://[::1]/internal for details'), false);
});

test('documentation, local NAT64, 6to4 and private-key params are refused', () => {
  for (const url of [
    'https://192.0.2.1/spec',
    'https://198.51.100.1/spec',
    'https://203.0.113.1/spec',
    'https://[64:ff9b:1:7f00:1::]/spec',
    'https://[2002:7f00:1::]/spec',
    'https://www.example.com/spec?private_key=abc',
  ]) {
    assert.equal(isPublicHttpsSourceUrl(url), false, url);
  }
});
