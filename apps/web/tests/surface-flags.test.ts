import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  closedSurfaceBody,
  publicRegistrationOpen,
  surfaceOpen,
} from '../src/lib/surface-flags.ts';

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

test('closedSurfaceBody refuses closed surfaces and passes open ones', () => {
  assert.equal(closedSurfaceBody('garage', { VISION_GARAGE: 'open' }), null);
  assert.deepEqual(closedSurfaceBody('garage', {}), {
    code: 'FEATURE_CLOSED',
    message: 'The garage surface is not open on this deployment',
  });
  assert.equal(
    closedSurfaceBody('account', { VISION_ACCOUNT: 'open', VERCEL_ENV: 'production' })?.code,
    'FEATURE_CLOSED',
  );
  assert.equal(closedSurfaceBody('finance', { VISION_FINANCE: 'open' })?.code, 'FEATURE_CLOSED');
});

test('garage links are drawn only while the garage surface is open', () => {
  const account = readFileSync(
    new URL('../src/app/[locale]/account/page.tsx', import.meta.url),
    'utf8',
  );
  assert.match(account, /const garageOpen = surfaceOpen\('garage'\);/);
  assert.ok(
    account.indexOf('{garageOpen ? (') < account.indexOf('href={`/${locale}/garage`}'),
    'account garage link is inside the garage-open branch',
  );

  const car = readFileSync(
    new URL('../src/app/[locale]/cars/[id]/page.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(
    car.indexOf("{surfaceOpen('garage') ? (") < car.indexOf('href={`/${locale}/garage`}'),
    'car garage link is inside the garage-open branch',
  );
});

test('the garage, account and community-viewer proxies refuse before the API call', () => {
  const cases: Array<[string, string, string]> = [
    ['../src/lib/garage-proxy.ts', "closedSurfaceBody('garage')", 'apiWithAuth(apiPath'],
    [
      '../src/app/api/account/profile/route.ts',
      "closedSurfaceBody('account')",
      "apiWithAuth('/users/me/profile'",
    ],
    [
      '../src/app/api/community/[...path]/route.ts',
      "closedSurfaceBody('communityViewer')",
      'apiWithAuth(`${apiPath}${query}`',
    ],
  ];
  for (const [file, guard, apiCall] of cases) {
    const src = readFileSync(new URL(file, import.meta.url), 'utf8');
    assert.ok(src.indexOf(guard) >= 0, `${file} has its surface guard`);
    assert.ok(src.indexOf(apiCall) > src.indexOf(guard), `${file} guard runs before the API call`);
  }
});
