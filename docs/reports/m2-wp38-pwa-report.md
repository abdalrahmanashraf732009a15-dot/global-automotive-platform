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
  precache list, network-first navigations, cache-first static files, activate-time cleanup.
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

1. Only `GET`, only this origin, never a path under `/api/`.
2. A navigation is network first. On success the copy is kept; on failure the cached copy of that
   URL answers, and if there is none, `/offline.html` does.
3. Files under `/_next/static/`, `/icons/`, `/fonts/`, `/images/`, `/models/`, `/hdri/`, `/cars/`,
   `/studio/` are cache first, and a fetched copy is stored only when it is a complete 200 from this
   origin (`status === 200 && ok && type === 'basic' && !redirected`).
4. `activate` deletes every cache whose name is not the current pair, so a deploy that renames the
   chunks drops the old store instead of growing it.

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

**Offline, with the server actually stopped** (puppeteer, after one controlled visit): the visited
page was answered from the cache (title `VISION`), and a URL this profile had never opened was
answered with `/offline.html` ("You are offline"). The worker reported controlling the page, and the
two caches `vision-precache-v1` and `vision-runtime-v1` were present.

**Old caches are cleaned.** With `studio-measure-v1` and `vision-precache-v0` planted by hand,
re-registering the worker left only `vision-precache-v1`.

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
