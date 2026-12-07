# Phase 9 — frontend audit (read-only)

Baseline: `main` = `8525b8b`. Read: `apps/web/src/app/[locale]/**` (page, cars, cars/[id], studio, login, admin),
`components/CarsBrowser.tsx`, `lib/completeness.ts`, `lib/api.ts`, `app/globals.css` (font and image sections).
Nothing was run in a browser here; axe (WCAG 2.2 AA, app + Storybook) and Lighthouse (mobile, median of 3) are green
in hosted CI on `8525b8b` (run `47705093657`) and on `925bb09` (run `47712701999`), and those are the only performance
and accessibility numbers I have. This audit is about the code and the data behind the page, not about pixels.

## What is in good shape

- **Fonts are self-hosted** with their OFL licences committed beside them (`public/fonts/*.woff2` +
  `*.OFL.txt`): Barlow Condensed, Noto Kufi Arabic, IBM Plex Mono, Cairo, Inter. No third-party font request on a
  page load, which is both a privacy and a Lighthouse win.
- **Bilingual by construction**: every page takes `[locale]`, `messages/{ar,en}.json` are the only string sources, and
  brand and model names stay in Latin script inside the Arabic UI, which is the owner's stated rule.
- **`bdi` isolation** is used around make/model/trim strings (`CarsBrowser.tsx`), so an English model name inside an
  RTL paragraph does not reorder the line. That is the detail that usually gets missed.
- **The cars list is a static page with a client-side filter** on purpose: the comment in `cars/page.tsx` explains
  that async server metadata gets streamed into `<body>` where Lighthouse and HTML-limited bots never see it. Someone
  thought about this.

## Findings

### F1 — the completeness badge renders for zero of the five cars (severity: high; the UI face of the two universes)

`CarsBrowser.tsx` looks the badge up as ``completeness?.[`${v.make.toLowerCase()}|${v.model.toLowerCase()}`]`` and
returns `null` when it misses. `completenessByModel()` builds its keys from `data/vehicles/**/*.json`. Measured on
`8525b8b`:

- dataset keys: **29** (`chery|tiggo 7 pro`, `lexus|es`, `mg|hs`, …)
- catalogue keys served by the API: **5** (`toyota|gr86`, `honda|civic type r`, `mazda|mx-5 miata`, `ford|mustang`,
  `honda|cr-v`)
- intersection: **0**

So the "11/34 specs complete" badge, which is one of the most honest things in this UI, never appears. It is not a bug
in the badge; it is the two-universes problem showing up where a visitor would see it. Any fix is downstream of the
owner's decision about which universe is the product.

### F2 — the dataset path is resolved from `process.cwd()`, and a miss is silent (severity: medium; same class as #54)

`completeness.ts`: `const DATA_DIR = join(process.cwd(), '..', '..', 'data')`. That is correct only when the build
runs with `apps/web` as the working directory, which is what `pnpm --filter @gap/web build` does. Run `next build`
from the repo root, from a different depth, or inside a container with a different layout, and the path resolves
somewhere else; the `catch` then returns `{}` and the badge silently disappears with no error and no log. This is the
same failure family as PR #54 (`fileURLToPath` vs `.pathname`): a path derived from an assumption about how the
process was started. `fileURLToPath(new URL('../../../../data', import.meta.url))` would be wrong under bundling too,
so the honest fix is a build-time env (`DATASET_DIR`) with a loud failure when it is missing.

### F3 — there is no error boundary and no loading boundary anywhere (severity: medium)

`apps/web/src/app` has no `error.tsx` and no `loading.tsx`; the only special file is `not-found.tsx`. `cars/page.tsx`
awaits `listVehicles()` with no try/catch, so an API failure during render produces Next's default 500 page, in
English, with a stack in development and a bare "Application error" in production. For a bilingual site whose whole
premise is that the API is up, the failure mode a visitor sees is the least designed screen in the product.

### F4 — no `next/image`, no `srcset`, no intrinsic dimensions on the hero or the section images (severity: low today,

medium when real photography lands)

`page.tsx` renders `<img src={`${hero.desktop}.jpg`} alt={t('hero.artAlt')}>` and section images with `alt=""`. There
is no `width`/`height`, so the browser reserves no space before the bytes arrive (CLS), and no `srcset`, so a phone
downloads the desktop file. Lighthouse mobile is green now, which is a statement about the current placeholder
weight, not about the hero the owner intends to ship. The owner's own hero pair (desktop 1916×821, mobile 1429×1100)
is exactly the case `next/image` exists for.

### F5 — the Suspense fallback is the full list, not a skeleton (severity: low)

`cars/page.tsx` passes `<CarsListView …>` as the `Suspense` fallback and `CarsBrowser` as the child, so the list is
rendered twice in the streamed HTML and the DOM is swapped after hydration. With five cars nobody notices; with a real
catalogue the page will paint a full list, then re-render it, and the scroll position and any tap that landed in the
first 200 ms go with it.

### F6 — the studio viewer renders a raw `<img>` for the fallback, which is right, but nothing tells a no-WebGL visitor

why (severity: low, product)

`StudioViewer.tsx` and `StudioLaunch.tsx` both fall back to an `<img>`. The copy that explains the fallback is the
thing to check with the owner: a visitor on a phone that cannot do WebGL should be told what they are looking at, not
handed a still image with no explanation. NOT verified in a browser: the no-WebGL path is not exercised by the current
e2e specs (they run in Chromium and WebKit with WebGL available).

## Not covered (phase 9 still open)

- Real rendering: no browser here, so layout, RTL behaviour at 11 widths, tap targets and the mobile menu are proven
  only by the hosted Playwright + axe jobs.
- `apps/web/e2e/**`: what the specs actually assert, and which pages they never visit.
- Bundle composition: the CI job publishes first-load JS per route to the step summary, but nothing compares it to a
  budget, so a 40 % regression would be green.
