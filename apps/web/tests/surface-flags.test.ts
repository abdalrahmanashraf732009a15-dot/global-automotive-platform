import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  closedSurfaceBody,
  publicRegistrationOpen,
  surfaceOpen,
} from '../src/lib/surface-flags.ts';
import { garageAddHref, garageAddId, garageAddQuery } from '../src/lib/garage-link.ts';

test('expanded-launch surfaces are closed by default', () => {
  assert.equal(surfaceOpen('account', {}), false);
  assert.equal(surfaceOpen('garage', {}), false);
  assert.equal(surfaceOpen('communityViewer', {}), false);
  assert.equal(surfaceOpen('communityPhotoUpload', {}), false);
  assert.equal(surfaceOpen('partPhotoUpload', {}), false);
  assert.equal(surfaceOpen('adminMediaUpload', {}), false);
  assert.equal(
    surfaceOpen('communityPhotoUpload', { VISION_COMMUNITY_PHOTO_UPLOAD: 'true' }),
    false,
  );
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
  assert.equal(
    surfaceOpen('communityPhotoUpload', {
      VERCEL_ENV: 'preview',
      VISION_COMMUNITY_PHOTO_UPLOAD: 'open',
    }),
    true,
  );
  /* One surface opening never opens another. */
  assert.equal(surfaceOpen('garage', { VISION_ACCOUNT: 'open' }), false);
  assert.equal(surfaceOpen('communityPhotoUpload', { VISION_COMMUNITY_VIEWER: 'open' }), false);
});

test('expanded launch opens only recognised production; storage stays hard-closed', () => {
  const open = {
    VISION_ACCOUNT: 'open',
    VISION_GARAGE: 'open',
    VISION_COMMUNITY_VIEWER: 'open',
    VISION_COMMUNITY_PHOTO_UPLOAD: 'open',
    VISION_PART_PHOTO_UPLOAD: 'open',
    VISION_ADMIN_MEDIA_UPLOAD: 'open',
  };
  assert.equal(surfaceOpen('account', { ...open, VERCEL_ENV: 'production' }), true);
  assert.equal(surfaceOpen('garage', { ...open, GAP_PHASE: 'public' }), true);
  assert.equal(
    surfaceOpen('communityViewer', { ...open, VERCEL_ENV: 'production', GAP_PHASE: 'public' }),
    true,
  );
  /* Contradictory or undeclared production declarations fail closed. */
  assert.equal(
    surfaceOpen('account', { ...open, VERCEL_ENV: 'production', GAP_PHASE: 'preview' }),
    false,
  );
  assert.equal(
    surfaceOpen('garage', { ...open, VERCEL_ENV: 'preview', GAP_PHASE: 'public' }),
    false,
  );
  assert.equal(surfaceOpen('communityViewer', { ...open, NODE_ENV: 'production' }), false);
  /* Storage decision: temporary local disk is never production storage. */
  assert.equal(surfaceOpen('communityPhotoUpload', { ...open, VERCEL_ENV: 'production' }), false);
  assert.equal(surfaceOpen('communityPhotoUpload', { ...open, GAP_PHASE: 'public' }), false);
  assert.equal(surfaceOpen('communityPhotoUpload', { ...open, NODE_ENV: 'production' }), false);
  assert.equal(surfaceOpen('partPhotoUpload', { ...open, VERCEL_ENV: 'production' }), false);
  assert.equal(surfaceOpen('partPhotoUpload', { ...open, GAP_PHASE: 'public' }), false);
  assert.equal(surfaceOpen('partPhotoUpload', { ...open, NODE_ENV: 'production' }), false);
  assert.equal(surfaceOpen('adminMediaUpload', { ...open, VERCEL_ENV: 'production' }), false);
  assert.equal(surfaceOpen('adminMediaUpload', { ...open, NODE_ENV: 'production' }), false);
  /* An undeclared production runtime is production too; a declared
     preview/private review deployment stays reviewable. */
  assert.equal(surfaceOpen('garage', { ...open, NODE_ENV: 'production' }), false);
  assert.equal(
    surfaceOpen('garage', { ...open, NODE_ENV: 'production', VERCEL_ENV: 'preview' }),
    true,
  );
  assert.equal(
    surfaceOpen('garage', { ...open, NODE_ENV: 'production', GAP_PHASE: 'private' }),
    true,
  );
  /* VERCEL_ENV=development is not a review declaration. */
  assert.equal(
    surfaceOpen('garage', { ...open, NODE_ENV: 'production', VERCEL_ENV: 'development' }),
    false,
  );
  assert.equal(
    publicRegistrationOpen({
      PUBLIC_REGISTRATION: 'open',
      NODE_ENV: 'production',
      VERCEL_ENV: 'development',
    }),
    false,
  );
  assert.equal(
    surfaceOpen('garage', { ...open, NODE_ENV: 'production', VERCEL_ENV: 'prodution' }),
    false,
  );
  assert.equal(surfaceOpen('garage', { ...open, GAP_PHASE: 'staging' }), false);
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
  assert.equal(
    publicRegistrationOpen({ PUBLIC_REGISTRATION: 'open', NODE_ENV: 'production' }),
    false,
  );
});

test('the web registration proxy applies the production lock before the API call', () => {
  const route = readFileSync(
    new URL('../src/app/api/auth/register/route.ts', import.meta.url),
    'utf8',
  );
  const guard = route.indexOf('if (!publicRegistrationOpen())');
  const apiCall = route.indexOf('authorizedApiFetch(`${base()}/auth/register`');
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
    closedSurfaceBody('account', { VISION_ACCOUNT: 'open', VERCEL_ENV: 'production' }),
    null,
  );
  assert.equal(
    closedSurfaceBody('account', { VISION_ACCOUNT: 'open', NODE_ENV: 'production' })?.code,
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
    car.indexOf("{surfaceOpen('garage') ? (") < car.indexOf('href={garageAddHref(locale, car)}'),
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

test('community photo upload refuses at the proxy and the picker is drawn only while open', () => {
  const route = readFileSync(
    new URL('../src/app/api/community/[...path]/route.ts', import.meta.url),
    'utf8',
  );
  const guard = route.indexOf("closedSurfaceBody('communityPhotoUpload')");
  assert.ok(guard >= 0, 'community photo upload guard is present');
  assert.ok(
    route.indexOf('apiWithAuth(`${apiPath}${query}`') > guard,
    'upload guard runs before the API call',
  );
  /* Existing-photo read/delete stay open for supervision and removal. */
  assert.match(route, /method === 'GET' \|\| method === 'DELETE'/);

  const page = readFileSync(
    new URL('../src/app/[locale]/community/page.tsx', import.meta.url),
    'utf8',
  );
  assert.match(page, /photoUploadEnabled=\{surfaceOpen\('communityPhotoUpload'\)\}/);

  const feed = readFileSync(
    new URL('../src/components/CommunityFeed.tsx', import.meta.url),
    'utf8',
  );
  assert.match(
    feed,
    /const photoPreviewOffered = photoUploadEnabled && Boolean\(L\.communityImagePreviewNote\);/,
  );
  assert.ok(
    feed.indexOf('{photoPreviewOffered ? (') < feed.indexOf('className="cm-add-photo"'),
    'add-photo button is inside the upload-open branch',
  );
});

test('part photo upload refuses at the proxy and the file picker is drawn only while open', () => {
  const route = readFileSync(
    new URL('../src/app/api/part-offers/[...path]/route.ts', import.meta.url),
    'utf8',
  );
  const guard = route.indexOf("closedSurfaceBody('partPhotoUpload')");
  assert.ok(guard >= 0, 'part photo upload guard is present');
  assert.ok(route.indexOf('apiWithAuth(apiPath') > guard, 'upload guard runs before the API call');
  const page = readFileSync(
    new URL('../src/app/[locale]/parts/sell/page.tsx', import.meta.url),
    'utf8',
  );
  assert.match(page, /photoUploadEnabled=\{surfaceOpen\('partPhotoUpload'\)\}/);
  const form = readFileSync(new URL('../src/components/SellPartForm.tsx', import.meta.url), 'utf8');
  assert.ok(
    form.indexOf('{photoUploadEnabled ? (') < form.indexOf("t('photoUpload')"),
    'file picker is inside the upload-open branch',
  );
  /* External photo URLs stay available while upload is closed. */
  assert.ok(form.indexOf("t('photoUrl')") > form.indexOf('{photoUploadEnabled ? ('));
});

test('garage deep link carries the exact configuration and capped picker text', () => {
  const id = '123e4567-e89b-42d3-a456-426614174000';
  assert.equal(
    garageAddHref('ar', { id, make: 'Kia', model: 'Rio', trim: 'EX', year: 2018 }),
    `/ar/garage?add=${id}&q=Kia+Rio+EX+2018`,
  );
  assert.equal(garageAddId(id), id);
  assert.equal(garageAddId('not-a-uuid'), null);
  assert.equal(garageAddId([id]), null);
  assert.equal(garageAddQuery(`  ${'x'.repeat(80)}  `).length, 64);
  assert.equal(garageAddQuery(['Kia']), '');
});

test('sign-up entry points are drawn only while registration is open', () => {
  const layout = readFileSync(new URL('../src/app/[locale]/layout.tsx', import.meta.url), 'utf8');
  /* The layout is static: registration state must arrive per request
     (SurfaceGate), never baked from a preview build into production HTML. */
  assert.doesNotMatch(layout, /publicRegistrationOpen\(\)/);
  assert.match(layout, /<RegistrationHeaderLink /);
  assert.match(layout, /registrationLink=\{\{ href: `\/\$\{locale\}\/sign-up`/);
  const gate = readFileSync(new URL('../src/components/SurfaceGate.tsx', import.meta.url), 'utf8');
  assert.match(gate, /registrationOpen: false/);
  assert.match(gate, /if \(!registrationOpen\) return null;/);
  const stateRoute = readFileSync(
    new URL('../src/app/api/surface-state/route.ts', import.meta.url),
    'utf8',
  );
  assert.match(stateRoute, /force-dynamic/);
  assert.match(stateRoute, /no-store/);
  const carPage = readFileSync(
    new URL('../src/app/[locale]/cars/[id]/page.tsx', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(carPage, /surfaceOpen\('garage'\)/);
  assert.match(carPage, /<GarageGate\s/);

  const signIn = readFileSync(
    new URL('../src/app/[locale]/sign-in/SignInCard.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(
    signIn.indexOf('{registrationOpen ? (') < signIn.indexOf('href={`/${locale}/sign-up`}'),
    'sign-in switch is inside the registration-open branch',
  );

  const community = readFileSync(
    new URL('../src/components/CommunityFeed.tsx', import.meta.url),
    'utf8',
  );
  assert.match(community, /registrationOpen && L\.authNoAccount/);

  const account = readFileSync(
    new URL('../src/components/AccountSessionActions.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(
    account.indexOf('{registrationOpen ? (') < account.indexOf('href={`/${locale}/sign-up`}'),
    'account sign-up link is inside the registration-open branch',
  );
});

test('compare garage action links only while the garage surface is open', () => {
  const board = readFileSync(
    new URL('../src/components/CompareBoard.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(
    board.indexOf('{garageOpen ? (') < board.indexOf('href={garageAddHref(locale, c)}'),
    'compare garage link is inside the garage-open branch',
  );
  assert.match(board, /garageOpen \? labels\.garageOpenNote : labels\.garageNote/);
  const page = readFileSync(
    new URL('../src/app/[locale]/cars/compare/page.tsx', import.meta.url),
    'utf8',
  );
  assert.match(page, /garageOpen=\{surfaceOpen\('garage'\)\}/);
});

test('exact garage candidate lookup refuses before the API call while closed', () => {
  const route = readFileSync(
    new URL('../src/app/api/garage/search/route.ts', import.meta.url),
    'utf8',
  );
  const guard = route.indexOf("closedSurfaceBody('garage')");
  const apiCall = route.indexOf('apiWithAuth(`/vehicles/${encodeURIComponent(id)}`)');
  assert.ok(guard >= 0, 'garage guard is present');
  assert.ok(apiCall > guard, 'garage guard runs before the exact-id API call');
  assert.match(route, /car\.id !== id/);
});

test('flagged pages render per request, never from a build-time flag state', () => {
  for (const page of ['account', 'garage', 'community', 'sign-in', 'sign-up']) {
    const src = readFileSync(
      new URL(`../src/app/[locale]/${page}/page.tsx`, import.meta.url),
      'utf8',
    );
    assert.match(
      src,
      /export const dynamic = 'force-dynamic';/,
      `${page} must evaluate surface/registration flags at request time`,
    );
  }
});
