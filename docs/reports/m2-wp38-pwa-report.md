# WP38 — the installable app: manifest, service worker, offline fallback

Order 042/044, M2 Foundation. Branch `feat/m2-wp38-pwa` off `feat/vision-phase-a` at
`22e8f110d08efc30bcc15f08935206e745acfd08`. No migration, no dependency added, no change to
`ci.yml`, `bundle-budget.json`, `bundle-budget-exceptions.yaml` or `axe.mjs`.

## What the site is now

| Before                                                                                                                                                    | After                                                                                                                                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No web app manifest, no icons beyond `icon.svg`                                                                                                           | `public/manifest.json` with name, short name, start URL, display, theme and three PNG icons (192, 512, maskable 512) plus a 180 apple-touch icon                                                       |
| One service worker, `/sw-measure.js`, registered on the measure page only, caching every response it got — error pages included (`TECHNICAL_RISKS.md` R9) | One worker for the origin, `/sw.js`, built from `src/app/sw.ts`, registered from the root layout after `load`; stores only a complete 200 from this origin, never an `/api/` response, never a non-GET |
| Nothing to show when a navigation fails                                                                                                                   | `public/offline.html`, a static bilingual page the worker serves when the network is down and the URL was never cached                                                                                 |

## The files

- `apps/web/public/manifest.json` — the manifest. `start_url` is `/en` (the default locale, so an
  installed app opens without a redirect), `scope` `/`, `display` `standalone`, theme `#ffffff`
  (the header's own surface) and background `#f0f3f8` (the page ground), both read from
  `packages/ui/src/tokens.css`.
- `apps/web/public/icons/{icon-192,icon-512,maskable-512,apple-touch-icon-180}.png` — the brand
  mark from `BrandMark.tsx` (two open chevrons, the frame's own drawing) rasterised on the
  `--gap-navy-900` ground at each size the manifest claims. Not a placeholder: the same paths the
  header draws, the maskable one inset to the 80% safe zone.
- `apps/web/src/app/sw.ts` — the worker, in TypeScript like the rest of the app. Cache version,
  precache list, network-first navigations, cache-first only for the hashed build files,
  stale-while-revalidate for every other asset, activate-time cleanup.
- `apps/web/public/sw.js` — the compiled worker, committed. It is the file the browser downloads, so
  it is the file a reviewer reads; `scripts/pwa.test.mjs` recompiles the source and fails if the two
  drift apart.
- `apps/web/scripts/build-sw.mjs` — the one-step compile (`tsc -p tsconfig.sw.json`), run by
  `prebuild` and available as `pnpm --filter @gap/web build:sw`.
- `apps/web/tsconfig.sw.json` — the worker's own project, with the WebWorker lib. The app's
  `tsconfig.json` excludes `src/app/sw.ts` for the same reason: one lib per runtime, and the worker
  is still fully typechecked, by the compile that produces the served file.
- `apps/web/src/components/ServiceWorkerRegister.tsx` — registers `/sw.js` on the window `load`
  event and only in a production build.
- `apps/web/next.config.ts` — `withPWA()` wraps the existing config and adds the headers the two
  files need: `/sw.js` is `no-cache, no-store, must-revalidate` with `Service-Worker-Allowed: /`
  (a worker the HTTP cache keeps is a worker the next deploy cannot replace), the manifest is cached
  for an hour, the offline page is revalidated.
- `apps/web/src/app/[locale]/layout.tsx` — `manifest`, the icon set, the apple-touch icon and
  `viewport.themeColor`, which must equal the manifest's `theme_color` (the "address bar matches
  brand colours" audit reads both; the test asserts they still agree).
- `apps/web/scripts/pwa.test.mjs` — 11 tests, in the existing `test:unit` list so the `quality` job
  runs them.

Removed: `apps/web/public/sw-measure.js` and `apps/web/src/components/SwRegister.tsx`. Two workers
cannot share one origin's scope — the second registration replaces the first — and the site worker
already caches what the measure page needs (`/models/`, `/hdri/`, `/_next/static/`), while closing
R9. The measure page keeps its offline behaviour; `TECHNICAL_RISKS.md` R9 records the closure and
`IMPLEMENTATION_STATUS.md` rows 9 and 22 were updated with it.

## Caching rules, in one place

Order 052 revised these after review; the rules below are the ones in `src/app/sw.ts` now.

1. Only `GET`, only this origin, never a path under `/api/`.
2. A navigation to `/{en,ar}/admin` or `/{en,ar}/login` is not intercepted at all: no read, no
   write. A signed-in page in a cache is a page the next person at this device can open.
3. Any other navigation is network first. On success the copy is kept if it may be kept; on failure
   the cached copy of that URL answers, and if there is none, `/offline.html` does.
4. `/_next/static/` is cache first. Those names carry their content hash, so the bytes behind a URL
   never change and a revalidation is a wasted round trip.
5. Everything else the site serves as an asset, `/_next/image` included, is stale-while-revalidate:
   the cached copy answers at once and a fresh one replaces it in the background, so a picture that
   changed upstream is picked up on the next visit without blocking this one.
6. A copy is stored only when it is a complete 200 from this origin
   (`status === 200 && ok && type === 'basic' && !redirected`) **and** its `Cache-Control` says
   neither `no-store` nor `private`. Next sends `private, no-cache, no-store` on every page it
   renders per user, so this is what keeps an account page, a search result or an admin list off the
   device; the path list in rule 2 is the second line of defence, not the only one.
7. The runtime cache holds at most **50** entries. A hit re-inserts the entry, the Cache API keeps
   insertion order, and the trim drops from the front, so the least recently used entry goes first.
8. `activate` deletes only the caches whose name it does not recognise. It does not clear its own:
   the vision runtime entries persist across deploys and are bounded by rule 7 alone.

## Measured

Run locally on the built app (`pnpm --filter @gap/web build` then `pnpm --filter @gap/web start`),
Chrome 141 headless, on this head before pushing.

**Lighthouse PWA score: 1.00 (100) on `/en` and 1.00 (100) on `/ar`.** Lighthouse 12.0 removed the
PWA category, so the number comes from Lighthouse 11.7.1, the last release that still scores it;
every scored PWA audit passes on both locales (`installable-manifest`, `maskable-icon`,
`splash-screen`, `themed-omnibox`, `content-width`, `viewport`), and the three unscored
(manual) audits are the ones Lighthouse always leaves unscored.

The four categories the CI gate does score, measured with the repository's own Lighthouse 13.7.0 on
`/en`, mobile: performance **0.96**, accessibility **1.00**, best-practices **1.00**, SEO **1.00**,
against thresholds 0.9 / 1 / 0.95 / 1 in `apps/web/lighthouse.config.json`.

**Bundle budget: pass, 35 routes within baseline + 8 kB, shared first-load JS unchanged at 103 kB.**
The registration is a client component that renders nothing and waits for `load`, so nothing moved
on the critical path; the two files the worker needs are static and never enter a route bundle.

**Offline, with the server actually stopped** (puppeteer, order-052 worker, fresh profile): the
home page was answered from the cache (title `VISION`), a URL this profile had never opened was
answered with `/offline.html` (Arabic first), and `/{en,ar}/login` gave a network error instead of
anything from a cache. One controlled visit left 19 runtime entries, 14 of them `/_next/static/`
chunks; an image fetched through the worker (`/images/hero/hero-ltr-desktop.webp`) was stored by the
stale-while-revalidate path. Neither cache held an `/admin`, `/login` or `/search` path.

**The cache is bounded.** With 60 dummy entries written straight into the runtime cache (79 entries
in total), one more navigation left exactly 50: the cap holds and the oldest entries go first.

**Old caches are cleaned.** With `studio-measure-v1` and `vision-precache-v0` planted by hand,
re-registering the worker left only its own current caches.

## Order 052 (review fixes)

Two defects were found in the first head and are fixed here.

- **A — private responses were storable.** `storable()` looked at status, type and redirect only, so
  the Cache API accepted `/admin`, `/login` and `/search`, which Next sends with
  `private, no-cache, no-store`: a user's email and session state stayed on the device after logout
  and could be served offline. `storable()` now refuses any `Cache-Control` carrying `no-store` or
  `private`, and `/{en,ar}/admin` and `/{en,ar}/login` are not intercepted at all.
- **B — cache-first reached too far.** It covered every listed prefix, including images, models and
  HDRIs, so a file that changed upstream was never revalidated. Cache-first is now `/_next/static/`
  only; everything else, `/_next/image` included, is stale-while-revalidate.
- The report said activate clears all caches. It does not, and never did: activate clears
  unknown-named caches only, and the vision runtime entries persist across deploys. Corrected above.
- `offline.html` is Arabic first, with the English block below it.
- The runtime cache is capped at 50 entries with least-recently-used eviction.

One more defect surfaced while verifying A and B end to end, and it is fixed here too: the store
path did not land. `cache.put` was handed a clone of a response whose other branch was still being
streamed to the page, and the write waited on a branch the renderer had to drain. Measured on the
built app with a fresh profile: the page answered, the runtime cache held only the 4 kB icon, and
neither the document nor any build chunk was ever stored, while every unit test passed. The body is
now read in full (`complete()`) before a response is returned to the page and before it is stored;
the same measurement then shows 19 runtime entries, 14 of them build chunks, and the home page
opening from the cache with the server stopped. The check is in `scripts/pwa.test.mjs` (the five
buffered store sites), and the functional run is recorded below.

## Local gates before pushing

`pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm --filter @gap/web test:unit` (11 new tests
among the existing ones), `node apps/web/scripts/check-bundle-budget.mjs` on the fresh build log.
The hosted run on the PR head is the verdict on the five required checks and the `Database` job; this
report does not claim them on its own.

## What this WP did not do

- Add a dependency. `next-pwa` and Workbox would have brought a webpack plugin, a generated worker
  nobody reviews and a lockfile change for a manifest, two cache rules and an offline page; the
  worker here is 5.4 kB of readable TypeScript.
- Add push notifications, background sync, or an install prompt. WP28 is push, and the prompt is a
  product decision, not a build step.
- Cache any API response, or serve a stale price, session or admin list. The API stays the only
  source for live data.
- Change the Lighthouse gate, the bundle budget or `ci.yml`. The PWA checks run inside `test:unit`,
  which the existing `quality` job already runs.
- Make the manifest per-locale. There is one manifest, `lang: "en"`, matching `start_url: "/en"`;
  the Arabic site is reachable from it and from the app's own navigation.
