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
  assert.match(worker, /response\.status === 200/);
  assert.match(worker, /response\.ok/);
  assert.match(worker, /response\.redirected/);
  assert.match(worker, /url\.pathname\.startsWith\('\/api\/'\)/);
  assert.match(worker, /request\.method !== 'GET'/);
});

test('the offline page is a real page with no network dependency', () => {
  const offline = read('public', 'offline.html');
  assert.match(offline, /<html lang="en"/);
  assert.match(offline, /lang="ar"/);
  assert.doesNotMatch(offline, /<script/i);
  assert.doesNotMatch(offline, /https?:\/\//, 'the offline page must not fetch anything');
  assert.match(offline, /<meta name="robots" content="noindex"/);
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
