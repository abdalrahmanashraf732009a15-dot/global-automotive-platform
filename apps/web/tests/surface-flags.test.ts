import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { publicRegistrationOpen, surfaceOpen } from '../src/lib/surface-flags.ts';

test('branch-review surfaces are closed by default', () => {
  assert.equal(surfaceOpen('account', {}), false);
  assert.equal(surfaceOpen('garage', {}), false);
  assert.equal(surfaceOpen('communityViewer', {}), false);
  assert.equal(surfaceOpen('garage', { VISION_GARAGE: 'closed' }), false);
  assert.equal(surfaceOpen('garage', { VISION_GARAGE: 'true' }), false);
});

test('a surface opens only where its variable is exactly open', () => {
  assert.equal(surfaceOpen('account', { VISION_ACCOUNT: 'open' }), true);
  assert.equal(surfaceOpen('garage', { VISION_GARAGE: ' open ' }), true);
  assert.equal(
    surfaceOpen('communityViewer', { VERCEL_ENV: 'preview', VISION_COMMUNITY_VIEWER: 'open' }),
    true,
  );
  /* One surface opening never opens another. */
  assert.equal(surfaceOpen('garage', { VISION_ACCOUNT: 'open' }), false);
});

test('production is hard-closed whatever the variables say', () => {
  const open = { VISION_ACCOUNT: 'open', VISION_GARAGE: 'open', VISION_COMMUNITY_VIEWER: 'open' };
  assert.equal(surfaceOpen('account', { ...open, VERCEL_ENV: 'production' }), false);
  assert.equal(surfaceOpen('garage', { ...open, GAP_PHASE: 'public' }), false);
  assert.equal(surfaceOpen('communityViewer', { ...open, VERCEL_ENV: 'production' }), false);
});

test('finance never opens by variable, on any deployment', () => {
  assert.equal(surfaceOpen('finance', { VISION_FINANCE: 'open' }), false);
  assert.equal(surfaceOpen('finance', { VERCEL_ENV: 'preview', VISION_FINANCE: 'open' }), false);
});

test('public registration is closed unless explicitly open', () => {
  assert.equal(publicRegistrationOpen({}), false);
  assert.equal(publicRegistrationOpen({ PUBLIC_REGISTRATION: 'closed' }), false);
  assert.equal(publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open' }), true);
  assert.equal(
    publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open', VERCEL_ENV: 'preview' }),
    true,
  );
});

test('public registration is hard-closed in production', () => {
  assert.equal(
    publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open', VERCEL_ENV: 'production' }),
    false,
  );
  assert.equal(publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open', GAP_PHASE: 'public' }), false);
  assert.equal(
    publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open', VERCEL_ENV: ' Production ' }),
    false,
  );
});

test('the web registration proxy applies the production lock before the API call', () => {
  const route = readFileSync(
    new URL('../src/app/api/auth/register/route.ts', import.meta.url),
    'utf8',
  );
  const guard = route.indexOf('if (!publicRegistrationOpen())');
  const apiCall = route.indexOf('fetch(`${base()}/auth/register`');
  assert.ok(guard >= 0, 'registration guard is present');
  assert.ok(apiCall > guard, 'registration guard runs before the API call');
  assert.match(route, /code: 'REGISTRATION_CLOSED'/);
});
