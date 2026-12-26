// META-011: the preview flag, and the two places a crawler reads.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PREVIEW_ROBOTS_HEADER,
  isPreviewDeployment,
  normaliseOrigin,
  previewDeploymentOrigins,
  robotsPolicy,
} from './preview-mode.mjs';

test('a preview is the pair: GAP_PHASE=preview and VERCEL_ENV=preview', () => {
  assert.equal(isPreviewDeployment({ GAP_PHASE: 'preview', VERCEL_ENV: 'preview' }), true);
});

test('either half alone is not a preview', () => {
  assert.equal(isPreviewDeployment({ GAP_PHASE: 'preview' }), false);
  assert.equal(isPreviewDeployment({ VERCEL_ENV: 'preview' }), false);
  assert.equal(isPreviewDeployment({ GAP_PHASE: 'public', VERCEL_ENV: 'preview' }), false);
  assert.equal(isPreviewDeployment({ GAP_PHASE: 'private', VERCEL_ENV: 'preview' }), false);
  assert.equal(isPreviewDeployment({}), false);
});

test('the preview flag is read with surrounding space tolerated', () => {
  assert.equal(isPreviewDeployment({ GAP_PHASE: ' preview ', VERCEL_ENV: ' preview ' }), true);
});

test('a preview disallows every crawler; a non-preview allows the site', () => {
  assert.deepEqual(robotsPolicy(true), { rules: { userAgent: '*', disallow: '/' } });
  assert.deepEqual(robotsPolicy(false), { rules: { userAgent: '*', allow: '/' } });
});

test('the noindex header is a single response header', () => {
  assert.equal(PREVIEW_ROBOTS_HEADER.key, 'X-Robots-Tag');
  assert.match(PREVIEW_ROBOTS_HEADER.value, /noindex/);
  assert.match(PREVIEW_ROBOTS_HEADER.value, /nofollow/);
});

test('the accepted origins come from Vercel, with a scheme added when missing', () => {
  assert.deepEqual(previewDeploymentOrigins('gap-web-abc.vercel.app', undefined), [
    'https://gap-web-abc.vercel.app',
  ]);
  assert.deepEqual(previewDeploymentOrigins(undefined, 'https://gap-web-git-b.vercel.app/'), [
    'https://gap-web-git-b.vercel.app',
  ]);
  assert.deepEqual(previewDeploymentOrigins('', '  '), []);
  assert.deepEqual(previewDeploymentOrigins('same.vercel.app', 'same.vercel.app'), [
    'https://same.vercel.app',
  ]);
});

test('an origin is https, no path, no trailing slash, or nothing', () => {
  assert.equal(
    normaliseOrigin('https://gap-web-abc.vercel.app/'),
    'https://gap-web-abc.vercel.app',
  );
  assert.equal(normaliseOrigin('https://gap-web-abc.vercel.app'), 'https://gap-web-abc.vercel.app');
  assert.equal(normaliseOrigin('http://gap-web-abc.vercel.app'), null);
  assert.equal(normaliseOrigin('https://gap.example/ar/cars'), null);
  assert.equal(normaliseOrigin('not a url'), null);
  assert.equal(normaliseOrigin(''), null);
});
