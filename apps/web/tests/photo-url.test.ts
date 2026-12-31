/**
 * Uploaded-photo URL spellings (حذف ملفات): the API-relative path stored on
 * offers/posts must map to the same-origin proxy for display and DELETE,
 * and external dealer URLs must never look like our uploads.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/photo-url.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { photoDisplayUrl, uploadedPhotoRef } from '../src/lib/photo-url.ts';

test('part photo upload URL maps to the proxy (display + delete)', () => {
  const ref = uploadedPhotoRef('/part-offers/photos/parts/user-1/abc-123.jpg');
  assert.deepEqual(ref, {
    kind: 'parts',
    owner: 'user-1',
    name: 'abc-123.jpg',
    proxyUrl: '/api/part-offers/photos/parts/user-1/abc-123.jpg',
  });
  // The proxy spelling itself is recognised too (idempotent).
  assert.equal(uploadedPhotoRef(ref?.proxyUrl)?.proxyUrl, ref?.proxyUrl);
  assert.equal(
    photoDisplayUrl('/part-offers/photos/parts/user-1/abc-123.jpg'),
    '/api/part-offers/photos/parts/user-1/abc-123.jpg',
  );
});

test('community photo upload URL maps to the proxy', () => {
  const ref = uploadedPhotoRef('/community/photos/community/user-9/def-456.webp');
  assert.equal(ref?.kind, 'community');
  assert.equal(ref?.proxyUrl, '/api/community/photos/community/user-9/def-456.webp');
});

test('absolute and versioned spellings of our uploads map to the proxy', () => {
  assert.equal(
    uploadedPhotoRef('https://api.example.test/api/v1/part-offers/photos/parts/user-1/abc.jpg?x=1')
      ?.proxyUrl,
    '/api/part-offers/photos/parts/user-1/abc.jpg',
  );
});

test('external or malformed URLs are not our uploads', () => {
  for (const url of [
    'https://dealer.example/photos/parts/user-1/abc.jpg',
    '/part-offers/photos/parts/user-1/evil.exe',
    '/part-offers/photos/parts/../abc.jpg',
    '/community/photos/community/user-1/../../etc/passwd',
    '',
    null,
    undefined,
  ]) {
    assert.equal(uploadedPhotoRef(url), null, String(url));
  }
  assert.equal(photoDisplayUrl('https://dealer.example/x.jpg'), 'https://dealer.example/x.jpg');
});
