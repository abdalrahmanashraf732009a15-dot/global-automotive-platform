/* GENERATED FILE - do not edit. Source: apps/web/src/app/sw.ts. Rebuild with: pnpm --filter @gap/web build:sw */
"use strict";
/**
 * The site's service worker (WP38, revised by order 052).
 *
 * What it does, in the order the fetch handler decides it:
 *
 *  - `/api/`, a non-GET, another origin: untouched. Live data and writes are
 *    never answered from a cache.
 *  - A navigation to `/{en,ar}/admin` or `/{en,ar}/login`: untouched, no read
 *    and no write. A signed-in page in a cache is a page the next person at this
 *    device can open after the session ended.
 *  - A navigation to a flagged account/garage/community/auth surface:
 *    network only, with the offline page as the only fallback. Its HTML
 *    carries the deployment's surface/registration state, so a copy stored
 *    while a branch review was open must never answer after production has
 *    hard-closed that surface.
 *  - Any other navigation: network first, so a page is never stale while the
 *    network answers. The copy is kept only if it may be kept; on failure the
 *    cached copy of that URL answers, then `/offline.html`.
 *  - `/_next/static/`: cache first. Those file names carry their content hash,
 *    so the bytes behind a URL never change and a revalidation is a wasted
 *    round trip.
 *  - Everything else the site serves as an asset (`/_next/image`, icons, fonts,
 *    images, models, HDRIs, studio files): stale-while-revalidate. The
 *    cached copy answers at once and a fresh one replaces it in the background,
 *    so a picture or a model that changed upstream is picked up on the next
 *    visit without ever blocking this one.
 *  - `/cars/`: not intercepted at all (order 2026-12-29). Those pictures are
 *    answered by the access gate, and a stored copy would answer after the gate
 *    had withheld one. The request goes to the network and the gate decides.
 *
 * What it refuses to store, on purpose:
 *
 *  - anything that is not a complete 200 from this origin (`status === 200`,
 *    `ok`, `type === 'basic'`, not redirected);
 *  - anything whose `Cache-Control` says `no-store` or `private`. Next sends
 *    `private, no-cache, no-store` on the pages it renders per user, so this is
 *    the rule that keeps a search result, an account page or an admin list off
 *    the device; the path list above is the second line of defence, not the
 *    only one.
 *
 * Storage is bounded: the runtime cache holds at most MAX_ENTRIES entries and
 * the least recently used one is dropped first. "Recently used" is real: a hit
 * re-inserts the entry, and the Cache API keeps insertion order, so the first
 * key `keys()` returns is the oldest one.
 *
 * On activate the worker deletes every cache whose name it does not recognise.
 * It does not clear its own: the vision runtime entries persist across deploys
 * and are only bounded by the cap above, which is why a second visit and an
 * offline visit do not re-download the site.
 *
 * This file is TypeScript because the rest of the app is, and it is compiled to
 * public/sw.js by scripts/build-sw.mjs (the app's tsconfig has no WebWorker
 * lib, so the worker has its own tsconfig.sw.json). The committed public/sw.js
 * is the served bytes; scripts/pwa.test.mjs fails if the two drift apart.
 */
/**
 * Bump this when the caching rules change; it is what invalidates old caches.
 *
 * v3 (2026-12-29): `/cars/` left the runtime cache, because those pictures are now
 * answered by the access gate and a stored copy would outlive a decision to withhold
 * one. The bump is what clears the copies already on a device: on activate the worker
 * deletes every cache whose name it does not recognise, so `vision-runtime-v2` and its
 * pictures go. A device that never opens the site again keeps its copy — see the note
 * on `/cars/` below.
 *
 * v4 (2026-12-31): flagged account/garage/community/auth navigations left the
 * runtime cache for the same reason: their HTML states whether a branch-review
 * surface or public registration is open in that deployment. The bump clears
 * any v3 copy that could otherwise answer offline with yesterday's flag state.
 */
const CACHE_VERSION = 'v8';
const PRECACHE = `vision-precache-${CACHE_VERSION}`;
const RUNTIME = `vision-runtime-${CACHE_VERSION}`;
const CURRENT_CACHES = new Set([PRECACHE, RUNTIME]);
/** The most entries the runtime cache keeps before it drops the least recently used. */
const MAX_ENTRIES = 50;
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
/** Hashed by the build: the bytes behind one of these URLs never change. */
const IMMUTABLE_PREFIXES = ['/_next/static/'];
/**
 * Everything else the site serves as an asset: serve, then refresh in the background.
 *
 * `/cars/` is deliberately absent (order 2026-12-29). A catalogue picture is served
 * only while its record allows it — `next.config.ts` sends `/cars/*` through the gate
 * in `app/api/media/cars/[...path]`, which answers 404 the moment the picture's record
 * withholds it — and a copy this worker stored would answer from the device first and
 * refresh in the background, so a withheld picture would still be drawn on the next
 * visit. Not intercepting the path is the rule: the request goes to the network, where
 * the gate is the only thing that answers.
 *
 * What this does not fix, and must not be read as fixing: a device that loaded a
 * picture before the withholding and never comes back keeps it in its HTTP cache. The
 * gate sends `max-age=0, must-revalidate`, so any later request revalidates and the
 * copy is replaced by the 404; but nothing can reach a device that never asks again.
 */
/* Public image groups answered by the display gate, like /cars/: a stored
   copy would draw a picture after its record withheld it. The optimizer
   path is checked separately because its URL carries the gated source in
   the query string. */
const GATED_IMAGE_PREFIXES = ['/cars/', '/images/sections/', '/images/vehicles/ai/'];
const GATED_IMAGE_PATHS = new Set(['/images/maps/world-ne-110m.svg']);
/** Pathname of an optimizer `url` parameter, relative or absolute spelling. */
function gatedImageSource(value) {
    if (!value)
        return '';
    try {
        return new URL(value, 'https://vision.invalid').pathname;
    }
    catch {
        return value;
    }
}
const REVALIDATE_PREFIXES = [
    '/_next/image',
    '/icons/',
    '/fonts/',
    '/images/',
    '/models/',
    '/hdri/',
    '/studio/',
];
/**
 * Pages that belong to one session. They are not intercepted at all, so nothing
 * about them reaches a cache even if a response ever forgot its Cache-Control.
 */
const NEVER_CACHE_NAVIGATION = /^\/(?:en|ar)\/(?:admin|login)(?:\/|$)/;
/**
 * Pages whose HTML is rendered from deployment surface/registration flags.
 * They are fetched from the network and never read from or written to a
 * cache; offline, only the generic offline page may answer.
 */
const FLAGGED_SURFACE_NAVIGATION = /^\/(?:en|ar)\/(?:account|garage|community|sign-in|sign-up|parts\/sell|cars\/compare)(?:\/|$)/;
const worker = self;
worker.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        // One missing file must not fail the install, and a file that says it may
        // not be stored is not stored here either.
        await Promise.allSettled(PRECACHE_URLS.map(async (url) => {
            const request = new Request(url, { cache: 'reload' });
            const response = await fetch(request);
            if (storable(response))
                await put(PRECACHE, request, await complete(response));
        }));
        await worker.skipWaiting();
    })());
});
worker.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        // Only caches this worker does not know by name go: the current pair is
        // kept, so a deploy does not throw away what a visitor already downloaded.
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
        if (NEVER_CACHE_NAVIGATION.test(url.pathname))
            return;
        if (FLAGGED_SURFACE_NAVIGATION.test(url.pathname)) {
            event.respondWith(navigationFromNetwork(request, event, false));
            return;
        }
        event.respondWith(navigationFromNetwork(request, event));
        return;
    }
    if (IMMUTABLE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
        event.respondWith(immutableFromCache(request, event));
        return;
    }
    if (GATED_IMAGE_PATHS.has(url.pathname) ||
        GATED_IMAGE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) ||
        (url.pathname === '/_next/image' &&
            GATED_IMAGE_PREFIXES.some((prefix) => gatedImageSource(url.searchParams.get('url')).startsWith(prefix))) ||
        (url.pathname === '/_next/image' &&
            GATED_IMAGE_PATHS.has(gatedImageSource(url.searchParams.get('url'))))) {
        return;
    }
    if (REVALIDATE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
        event.respondWith(staleWhileRevalidate(request, event));
    }
});
/**
 * A complete answer from this origin that is allowed to be stored. `no-store`
 * and `private` are the browser's own instruction and are obeyed here; they are
 * what Next sends on every page it renders per user.
 */
function storable(response) {
    if (response.status !== 200 || !response.ok || response.type !== 'basic' || response.redirected) {
        return false;
    }
    const cacheControl = (response.headers.get('Cache-Control') ?? '').toLowerCase();
    return !cacheControl.includes('no-store') && !cacheControl.includes('private');
}
/**
 * The same response with its body already read into memory.
 *
 * A response handed to the page and a clone handed to `cache.put` share one
 * stream, and the write waits on a branch the renderer has to drain: measured on
 * the built app, the page answered and the cache stayed empty, for the document
 * and for every build chunk, while the 4 kB icon landed. Reading the body before
 * the response is returned is what makes the write land every time.
 */
async function complete(response) {
    const body = await response.clone().arrayBuffer();
    return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
    });
}
/** Write one entry, re-inserting it so it counts as the most recently used, then trim. */
async function put(cacheName, request, response) {
    const cache = await caches.open(cacheName);
    await cache.delete(request);
    await cache.put(request, response);
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - MAX_ENTRIES; i += 1) {
        await cache.delete(keys[i]);
    }
}
function keep(event, cacheName, request, response) {
    event.waitUntil(put(cacheName, request, response).catch(() => undefined));
}
/** Mark a copy the worker already holds as the most recently used one. */
async function touch(request) {
    const held = await caches.match(request, { cacheName: RUNTIME });
    if (held)
        await put(RUNTIME, request, held);
}
/**
 * Network first: a page is never stale while the network answers. The cached
 * copy of the same URL is the first fallback, the offline page the second, so a
 * navigation that fails still lands on a page of this site. Flagged surfaces
 * pass `useCache=false`: no copy is read or written, and only the generic
 * offline page may answer when the network cannot.
 */
async function navigationFromNetwork(request, event, useCache = true) {
    // The document is stored under its URL, not under the navigation request: a
    // navigation Request cannot be re-issued as a cache key, and Next varies the
    // document on its own router headers, which change between two visits to the
    // same page. Matching ignores that Vary, so the second visit still finds it.
    const key = new Request(request.url);
    try {
        const response = await fetch(request);
        if (useCache && storable(response))
            keep(event, RUNTIME, key, await complete(response));
        return response;
    }
    catch {
        if (useCache) {
            const cached = await caches.match(key, { ignoreVary: true });
            if (cached)
                return cached;
        }
        const offline = await caches.match(OFFLINE_URL);
        if (offline)
            return offline;
        return new Response('Offline', {
            status: 503,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
    }
}
/** Cache first, for the files the build hashed. */
async function immutableFromCache(request, event) {
    const cached = await caches.match(request);
    if (cached)
        return cached;
    const response = await fetch(request);
    if (storable(response))
        keep(event, RUNTIME, request, await complete(response));
    return response;
}
/**
 * Serve what is held, then replace it in the background. A first visit has
 * nothing to serve, so it waits for the network and stores the answer; a later
 * visit is answered from the cache and the refresh never blocks it.
 */
async function staleWhileRevalidate(request, event) {
    const cached = await caches.match(request);
    if (cached) {
        event.waitUntil((async () => {
            const response = await fetch(request).catch(() => null);
            if (response && storable(response))
                await put(RUNTIME, request, await complete(response));
            else if (response &&
                (response.status === 404 ||
                    response.status === 410 ||
                    /\b(?:private|no-store)\b/i.test(response.headers.get('cache-control') ?? ''))) {
                /* A decisive refusal means the asset was removed or withheld;
                   keeping the stale copy would serve it forever. Network failure
                   (response === null) is the only case that keeps it for offline. */
                const cache = await caches.open(RUNTIME);
                await cache.delete(request, { ignoreVary: true });
            }
            else
                await touch(request);
        })().catch(() => undefined));
        return cached;
    }
    try {
        const response = await fetch(request);
        if (storable(response))
            keep(event, RUNTIME, request, await complete(response));
        return response;
    }
    catch {
        return new Response('Offline', {
            status: 504,
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
    }
}
