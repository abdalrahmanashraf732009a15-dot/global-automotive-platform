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

test('internal host shapes and credential-shaped params are refused', () => {
  for (const url of [
    'https://intranet/doc',
    'https://metadata/doc',
    'https://postgres/doc',
    'https://localhost../doc',
    'https://example..com/doc',
    'https://.example.com/doc',
    'https://foo.lan/doc',
    'https://foo.corp/doc',
    'https://foo.localdomain/doc',
    'https://www.example.com/spec?access_key=abc',
    'https://www.example.com/spec?sign=abc',
    'https://www.example.com/spec?pwd=abc',
    'https://www.example.com/spec?bearer=abc',
    'https://www.example.com/spec?private=abc',
    'https://www.example.com/spec?hmac=abc',
  ]) {
    assert.equal(isPublicHttpsSourceUrl(url), false, url);
  }
  assert.equal(evidenceUrlsArePublic({ url: 'https://www.example.com/spec?token=abc' }), false);
  assert.equal(evidenceUrlsArePublic(null), true);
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

test('semicolon credentials and non-https or bare internal evidence refuse', () => {
  assert.equal(isPublicHttpsSourceUrl('https://www.example.com/spec?a=1;token=secret'), false);
  assert.equal(isPublicHttpsSourceUrl('https://www.example.com/spec#a=1;token=secret'), false);
  assert.equal(evidenceUrlsArePublic('see ftp://127.0.0.1/admin'), false);
  assert.equal(evidenceUrlsArePublic('see 127.0.0.1/admin'), false);
  assert.equal(evidenceUrlsArePublic('see https://www.example.com/spec'), true);
});

test('credential path segments and bare internal evidence forms refuse', () => {
  for (const url of [
    'https://www.example.com/token/abc123/spec.pdf',
    'https://www.example.com/download;signature=abc123',
    'https://www.example.com/eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature/spec.pdf',
  ]) {
    assert.equal(isPublicHttpsSourceUrl(url), false, url);
  }
  for (const evidence of [
    'see ::1/admin',
    'see [fe80::1]/admin',
    'see fd00::1/admin',
    'see 127.1/admin',
    'see 192.168.1/admin',
  ]) {
    assert.equal(evidenceUrlsArePublic(evidence), false, evidence);
  }
  assert.equal(isPublicHttpsSourceUrl('https://www.example.com/docs/corolla.pdf'), true);
  assert.equal(evidenceUrlsArePublic('read at 12:30:45 from https://www.example.com/spec'), true);
});

test('credential-shaped values and bare signed evidence refuse', () => {
  const jwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature';
  assert.equal(isPublicHttpsSourceUrl(`https://www.example.com/spec?x=${jwt}`), false);
  assert.equal(isPublicHttpsSourceUrl(`https://www.example.com/spec#x=${jwt}`), false);
  assert.equal(evidenceUrlsArePublic('see //www.example.com/spec?token=abc'), false);
  assert.equal(evidenceUrlsArePublic('see www.example.com/token/abc'), false);
  assert.equal(evidenceUrlsArePublic('see www.example.com/spec'), true);
  assert.equal(evidenceUrlsArePublic('read at example.com/spec?token=abc'), false);
  assert.equal(evidenceUrlsArePublic('read at example.com:8080/spec?token=abc'), false);
  assert.equal(evidenceUrlsArePublic('read at example.com/spec'), true);
  assert.equal(evidenceUrlsArePublic('the spec.pdf states 169 hp'), true);
});

test('private IPv6 forms and prefixed bare signed evidence refuse', () => {
  for (const url of [
    'https://[::127.0.0.1]/spec',
    'https://[::ffff:0:7f00:1]/spec',
    'https://[fec0::1]/spec',
    'https://[100::1]/spec',
  ])
    assert.equal(isPublicHttpsSourceUrl(url), false, url);
  for (const evidence of [
    'see:example.com/spec?token=abc',
    '=example.com/spec?token=abc',
    '<example.com/spec?token=abc>',
  ])
    assert.equal(evidenceUrlsArePublic(evidence), false, evidence);
});

test('nested URLs, fragment paths and bare internal spellings refuse', () => {
  for (const url of [
    'https://example.com/spec?redirect=https://127.0.0.1/admin',
    'https://example.com/spec?redirect=//127.0.0.1/admin',
    'https://example.com/spec#/sig/abc123',
    'https://example.com/spec?next=/sig/abc123',
    'https://example.com/spec?signingKey=abc',
    'https://example.com/spec?encryptionKey=abc',
    'https://example.com/spec?passphrase=abc',
  ])
    assert.equal(isPublicHttpsSourceUrl(url), false, url);
  for (const evidence of [
    'user:pass@example.com/spec',
    'example.com%2Fspec%3Ftoken%3Dabc',
    'see [fe80::1%25eth0]/admin',
    'see fe80::1%eth0/admin',
    'see 2130706433/admin',
    'see 0x7f000001/admin',
    'postgres:5432/db',
    'intranet/admin',
    'metadata/admin',
  ])
    assert.equal(evidenceUrlsArePublic(evidence), false, evidence);
  assert.equal(evidenceUrlsArePublic('the spec.pdf states 169 hp'), true);
});

test('measured decimals in evidence are not shorthand addresses', () => {
  assert.equal(evidenceUrlsArePublic('Acceleration 0 - 100 km/h 10.1 sec'), true);
  assert.equal(evidenceUrlsArePublic('Compression ratio 10.5:1'), true);
  assert.equal(evidenceUrlsArePublic('see 127.1:8080/admin'), false);
});

test('akamai/imgix signatures and relative nested leaks refuse', () => {
  for (const url of [
    'https://cdn.example.com/spec.pdf?hdnea=exp=1~hmac=abc',
    `https://cdn.example.com/spec.pdf?s=${'a'.repeat(64)}`,
    `https://cdn.example.com/spec.pdf?hash=${'b'.repeat(40)}`,
    `https://cdn.example.com/spec.pdf?code=${'c'.repeat(32)}`,
    'https://example.com/spec?next=127.0.0.1/admin',
    'https://example.com/spec?next=token/abcdef',
  ])
    assert.equal(isPublicHttpsSourceUrl(url), false, url);
  assert.equal(isPublicHttpsSourceUrl('https://example.com/spec?page=2'), true);
  assert.equal(evidenceUrlsArePublic('see 127.1?token=abc'), false);
  assert.equal(evidenceUrlsArePublic('host 017700000001/admin'), false);
});
