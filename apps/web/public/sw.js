/* GENERATED FILE - do not edit. Source: apps/web/src/app/sw.ts. Rebuild with: pnpm --filter @gap/web build:sw */
"use strict";
/**
 * The site's service worker (WP38).
 *
 * It does three things and nothing else:
 *
 *  - keeps the static shell (build chunks, icons, fonts, catalogue images, 3D
 *    models and HDRIs) so a second visit and an offline visit do not re-download
 *    them;
 *  - answers a navigation from the network first, so a page is never served
 *    stale while the network is up, and falls back to the cached copy of that
 *    URL, then to /offline.html, when it is down;
 *  - names its caches with a version and deletes every cache it does not
 *    recognise on activate, so a deploy that changes the assets also drops the
 *    old ones instead of growing the store forever.
 *
 * What it refuses to do, on purpose: it never stores an API response, never
 * stores a response that is not a complete 200 from this origin, and never
 * stores a redirect. `public/sw-measure.js` cached whatever came back, error
 * pages included (docs/management/TECHNICAL_RISKS.md R9); this worker replaces
 * it and closes that hole.
 *
 * This file is TypeScript because the rest of the app is, and it is compiled to
 * public/sw.js by scripts/build-sw.mjs (the app's tsconfig has no WebWorker
 * lib, so the worker has its own tsconfig.sw.json). The committed public/sw.js
 * is the served bytes; scripts/pwa.test.mjs fails if the two drift apart.
 */
/** Bump this when the caching rules change; it is what invalidates old caches. */
const CACHE_VERSION = 'v1';
const PRECACHE = `vision-precache-${CACHE_VERSION}`;
const RUNTIME = `vision-runtime-${CACHE_VERSION}`;
const CURRENT_CACHES = new Set([PRECACHE, RUNTIME]);
const OFFLINE_URL = '/offline.html';
/** What the worker holds before it has seen a single page. */
const PRECACHE_URLS = [
    OFFLINE_URL,
    '/manifest.json',
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/maskable-512.png',
    '/icons/apple-touch-icon-180.png',
];
/** Paths whose files never change without changing their name. */
const STATIC_PREFIXES = [
    '/_next/static/',
    '/icons/',
    '/fonts/',
    '/images/',
    '/models/',
    '/hdri/',
    '/cars/',
    '/studio/',
];
const worker = self;
worker.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(PRECACHE);
        // One missing file must not fail the install: the offline page and the
        // manifest are what the worker cannot do without, the icons are a bonus.
        await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(new Request(url, { cache: 'reload' }))));
        await worker.skipWaiting();
    })());
});
worker.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const names = await caches.keys();
        await Promise.all(names.filter((name) => !CURRENT_CACHES.has(name)).map((name) => caches.delete(name)));
        await worker.clients.claim();
    })());
});
worker.addEventListener('fetch', (event) => {
    const request = event.request;
    if (request.method !== 'GET')
        return;
    const url = new URL(request.url);
    if (url.origin !== worker.location.origin)
        return;
    // Live data is never cached: a stale price, a stale session or a stale admin
    // list served from a cache would be a lie, and the API is the source of it.
    if (url.pathname.startsWith('/api/'))
        return;
    const isNavigation = request.mode === 'navigate' || (request.headers.get('accept') ?? '').includes('text/html');
    if (isNavigation) {
        event.respondWith(navigationFromNetwork(request, event));
        return;
    }
    if (STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
        event.respondWith(staticFromCache(request, event));
    }
});
/** A complete, cacheable answer from this origin, or null. */
function storable(response) {
    return (response.status === 200 && response.ok && response.type === 'basic' && !response.redirected);
}
function keep(event, cacheName, request, response) {
    const copy = response.clone();
    event.waitUntil(caches
        .open(cacheName)
        .then((cache) => cache.put(request, copy))
        .catch(() => undefined));
}
/**
 * Network first: a page is never stale while the network answers. The cached
 * copy of the same URL is the first fallback, the offline page the second, so a
 * navigation that fails still lands on a page of this site.
 */
async function navigationFromNetwork(request, event) {
    try {
        const response = await fetch(request);
        if (storable(response))
            keep(event, RUNTIME, request, response);
        return response;
    }
    catch {
        const cached = await caches.match(request);
        if (cached)
            return cached;
        const offline = await caches.match(OFFLINE_URL);
        if (offline)
            return offline;
        return new Response('Offline', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
    }
}
/** Cache first for content-addressed files, with a validated copy on the way back. */
async function staticFromCache(request, event) {
    const cached = await caches.match(request);
    if (cached)
        return cached;
    const response = await fetch(request);
    if (storable(response))
        keep(event, RUNTIME, request, response);
    return response;
}
