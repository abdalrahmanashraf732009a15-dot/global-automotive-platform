// WP38: the installable-app surface, checked as files rather than by hand.
//
// Four things can silently rot here and all four are cheap to assert:
//   - a manifest field the browser needs goes missing, or an icon the manifest
//     names is not at the size it claims;
//   - the committed public/sw.js is not what src/app/sw.ts compiles to;
//   - the worker loses its cache version, its cleanup, or its refusal to store
//     an error page (docs/management/TECHNICAL_RISKS.md R9);
//   - registration creeps back onto the critical path.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileSw } from './build-sw.mjs';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts) => readFileSync(join(webRoot, ...parts), 'utf8');
const manifest = JSON.parse(read('public', 'manifest.json'));
const worker = read('public', 'sw.js');

/** Width and height from a PNG's IHDR chunk, without a decoder. */
function pngSize(buffer) {
  assert.equal(buffer.subarray(1, 4).toString('latin1'), 'PNG', 'not a PNG');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

test('the manifest names the app, where it starts and how it displays', () => {
  assert.equal(typeof manifest.name, 'string');
  assert.ok(manifest.name.length > 1);
  assert.equal(manifest.short_name, 'VISION');
  assert.equal(manifest.start_url, '/en');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
  assert.match(manifest.background_color, /^#[0-9a-f]{6}$/i);
  assert.equal(manifest.lang, 'en');
});

test('the manifest carries a 192 and a 512 icon plus a maskable one', () => {
  const sizes = manifest.icons.map((icon) => `${icon.sizes}:${icon.purpose ?? 'any'}`);
  assert.ok(sizes.includes('192x192:any'), sizes.join(', '));
  assert.ok(sizes.includes('512x512:any'), sizes.join(', '));
  assert.ok(sizes.includes('512x512:maskable'), sizes.join(', '));
  for (const icon of manifest.icons) {
    assert.equal(icon.type, 'image/png');
    assert.ok(icon.src.startsWith('/icons/'), icon.src);
  }
});

test('every icon the manifest names exists at the size it claims', () => {
  for (const icon of manifest.icons) {
    const file = join(webRoot, 'public', icon.src.replace(/^\//, ''));
    assert.ok(existsSync(file), `missing ${icon.src}`);
    const [w, h] = icon.sizes.split('x').map(Number);
    assert.deepEqual(pngSize(readFileSync(file)), { width: w, height: h }, icon.src);
  }
});

test('the committed worker is the one the source compiles to', () => {
  assert.equal(worker, compileSw(), 'public/sw.js is stale: run pnpm --filter @gap/web build:sw');
});

test('the worker versions its caches and deletes the ones it does not know', () => {
  assert.match(worker, /const CACHE_VERSION = '[^']+'/);
  assert.match(worker, /caches\.delete\(/);
  assert.match(worker, /skipWaiting\(\)/);
  assert.match(worker, /clients\.claim\(\)/);
  assert.match(worker, /'\/offline\.html'/);
});

test('the worker stores only a complete 200 and never an API response', () => {
  assert.match(worker, /response\.status !== 200/);
  assert.match(worker, /response\.ok/);
  assert.match(worker, /response\.redirected/);
  assert.match(worker, /url\.pathname\.startsWith\('\/api\/'\)/);
  assert.match(worker, /request\.method !== 'GET'/);
});

test('a response that says no-store or private is never stored (order 052 A)', () => {
  // The header check sits inside storable(), the only path to a cache write.
  assert.match(
    worker,
    /const cacheControl = \(response\.headers\.get\('Cache-Control'\) \?\? ''\)/,
  );
  assert.match(worker, /!cacheControl\.includes\('no-store'\)/);
  assert.match(worker, /!cacheControl\.includes\('private'\)/);
  // Every write goes through put(), and put() is only reached through storable().
  const putCalls = worker.match(/\.put\(|put\(/g) ?? [];
  assert.ok(putCalls.length > 0);
  assert.doesNotMatch(worker, /cache\.put\([^)]*\)(?![\s\S]*storable)/);
});

test('the admin and login pages are never intercepted (order 052 A)', () => {
  assert.ok(
    worker.includes('const NEVER_CACHE_NAVIGATION = /^\\/(?:en|ar)\\/(?:admin|login)(?:\\/|$)/;'),
    'the admin and login path list is the compiled one',
  );
  assert.match(worker, /if \(NEVER_CACHE_NAVIGATION\.test\(url\.pathname\)\)/);
  // The exclusion runs before any respondWith on a navigation.
  const guard = worker.indexOf('NEVER_CACHE_NAVIGATION.test');
  const navHandler = worker.indexOf('navigationFromNetwork(request, event)');
  assert.ok(guard > 0 && guard < navHandler);
});

test('flagged surface pages are network-only and old flag-state copies are cleared', () => {
  assert.match(worker, /const CACHE_VERSION = 'v8';/);
  assert.ok(
    worker.includes(
      'const FLAGGED_SURFACE_NAVIGATION = /^\\/(?:en|ar)\\/(?:account|garage|community|sign-in|sign-up|parts\\/sell|cars\\/compare)(?:\\/|$)/;',
    ),
    'the flagged-surface path list is the compiled one',
  );
  assert.match(
    worker,
    /if \(FLAGGED_SURFACE_NAVIGATION\.test\(url\.pathname\)\) \{\s+event\.respondWith\(navigationFromNetwork\(request, event, false\)\);/,
  );
  assert.match(worker, /if \(useCache && storable\(response\)\)/);
  assert.match(worker, /if \(useCache\) \{\s+const cached = await caches\.match/);
});

test('cache-first is only for the hashed build files, the rest revalidates (order 052 B)', () => {
  assert.match(worker, /const IMMUTABLE_PREFIXES = \['\/_next\/static\/'\]/);
  const revalidate = /const REVALIDATE_PREFIXES = \[([\s\S]*?)\];/.exec(worker)?.[1] ?? '';
  for (const prefix of [
    '/_next/image',
    '/icons/',
    '/fonts/',
    '/images/',
    '/models/',
    '/hdri/',
    '/studio/',
  ]) {
    assert.ok(revalidate.includes(`'${prefix}'`), `missing ${prefix}`);
  }
  assert.ok(!revalidate.includes('/_next/static/'));
  /* `/cars/` used to be on this list. The catalogue pictures are answered by the
     access gate now, and a stored copy answers before the gate is asked, so the
     path must stay off the list: this assertion is what keeps it off. */
  assert.ok(!revalidate.includes("'/cars/'"), '/cars/ must not be cached by the worker');
  for (const gated of [
    '/cars/',
    '/images/sections/',
    '/images/vehicles/ai/',
    '/images/maps/world-ne-110m.svg',
  ]) {
    assert.ok(worker.includes(`'${gated}'`), `gated image path ${gated} must bypass the cache`);
  }
  assert.match(worker, /url\.pathname === '\/_next\/image'/);
  assert.match(worker, /function gatedImageSource\(value\)/);
  assert.match(worker, /gatedImageSource\(url\.searchParams\.get\('url'\)\)/);
  assert.match(worker, /staleWhileRevalidate\(request, event\)/);
  assert.match(worker, /immutableFromCache\(request, event\)/);
});

test('the runtime cache is capped and evicts the least recently used entry', () => {
  assert.match(worker, /const MAX_ENTRIES = 50;/);
  // A hit re-inserts the entry, and the Cache API keeps insertion order.
  assert.match(worker, /const body = await response\.clone\(\)\.arrayBuffer\(\);/);
  assert.match(worker, /await cache\.delete\(request\);\s+await cache\.put\(request, response\);/);
  assert.match(worker, /for \(let i = 0; i < keys\.length - MAX_ENTRIES; i \+= 1\)/);
  assert.match(worker, /async function touch\(request\)/);
});

test('a body is read in full before it is stored', () => {
  assert.match(worker, /async function complete\(response\)/);
  assert.match(worker, /const body = await response\.clone\(\)\.arrayBuffer\(\);/);
  const sites = worker.match(/await complete\(response\)/g) ?? [];
  assert.equal(sites.length, 5, `expected 5 buffered store sites, found ${sites.length}`);
});

test('a page is stored under its URL, matched without Next router Vary', () => {
  assert.match(worker, /const key = new Request\(request\.url\);/);
  assert.match(worker, /keep\(event, RUNTIME, key, await complete\(response\)\)/);
  assert.match(worker, /caches\.match\(key, \{ ignoreVary: true \}\)/);
});

test('activate clears unknown-named caches only, not its own', () => {
  assert.match(worker, /names\.filter\(\(name\) => !CURRENT_CACHES\.has\(name\)\)/);
  assert.match(worker, /const CURRENT_CACHES = new Set\(\[PRECACHE, RUNTIME\]\)/);
});

test('the offline page is a real page with no network dependency, Arabic first', () => {
  const offline = read('public', 'offline.html');
  assert.match(offline, /<html lang="ar" dir="rtl"/);
  assert.match(offline, /lang="en"/);
  const arabic = offline.indexOf('أنت غير متصل بالإنترنت');
  const english = offline.indexOf('You are offline');
  assert.ok(arabic > 0 && english > 0, 'both languages are present');
  assert.ok(arabic < english, 'Arabic comes first');
  assert.doesNotMatch(offline, /<script/i);
  assert.doesNotMatch(offline, /https?:\/\//, 'the offline page must not fetch anything');
  assert.match(offline, /<meta name="robots" content="noindex"/);
});

test('the sign-in and admin pages never register the worker', () => {
  const component = read('src', 'components', 'ServiceWorkerRegister.tsx');
  const workerSource = read('src', 'app', 'sw.ts');
  const fromComponent = /const SESSION_PAGE = (\/.*\/);/.exec(component)?.[1];
  const fromWorker = /const NEVER_CACHE_NAVIGATION = (\/.*\/);/.exec(workerSource)?.[1];
  assert.ok(fromComponent, 'the component has no session-page list');
  assert.ok(fromWorker, 'the worker has no session-page list');
  assert.equal(fromComponent, fromWorker, 'the two lists must be the same rule');
  assert.match(component, /if \(SESSION_PAGE\.test\(window\.location\.pathname\)\) return;/);
});

test('registration waits for load and runs only in a production build', () => {
  const component = read('src', 'components', 'ServiceWorkerRegister.tsx');
  assert.match(component, /addEventListener\('load', register/);
  assert.match(component, /process\.env\.NODE_ENV !== 'production'/);
  assert.match(component, /navigator\.serviceWorker\.register\('\/sw\.js'/);
  assert.doesNotMatch(component, /^import .*three/m);
});

test('the root layout links the manifest and the theme colour the manifest carries', () => {
  const layout = read('src', 'app', '[locale]', 'layout.tsx');
  assert.match(layout, /manifest: '\/manifest\.json'/);
  assert.match(layout, /themeColor: '#ffffff'/);
  assert.match(layout, /<ServiceWorkerRegister \/>/);
  const themeColor = /themeColor: '([^']+)'/.exec(layout)?.[1];
  assert.equal(themeColor?.toLowerCase(), manifest.theme_color.toLowerCase());
});

test('next.config serves the worker from the origin root and never caches it', () => {
  const config = read('next.config.ts');
  assert.match(config, /withPWA\(/);
  assert.match(config, /'Service-Worker-Allowed'/);
  assert.match(config, /source: '\/sw\.js'/);
  assert.match(config, /no-cache, no-store, must-revalidate/);
});

test('the old measure-page worker is gone, so one worker owns the origin', () => {
  assert.equal(existsSync(join(webRoot, 'public', 'sw-measure.js')), false);
  assert.equal(existsSync(join(webRoot, 'src', 'components', 'SwRegister.tsx')), false);
  const measurePage = read('src', 'app', '[locale]', 'studio', 'measure', 'page.tsx');
  assert.doesNotMatch(measurePage, /SwRegister/);
});
