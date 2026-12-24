# Lighthouse after: fonts and picture loading on the home page

PR 7 of the post-delivery batch. Branch `perf/web-lighthouse`, based on
`origin/feat/vision-phase-a` (e569339), pull request against `feat/vision-phase-a`.
Nothing here is merged, deployed or tagged.

## What the order asked for, and what this run actually found

The order named three levers: fonts, pictures, bundle. Two of them produced a
measured change; the third is blocked by the owner's own rule and is reported
below rather than worked around.

| #   | Order's premise                                                                    | What the code shows                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| --- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | "no `srcset` and no `next/image` in the project"                                   | The hero already ships `<picture>` with WebP sources and a two-width `srcset` for mobile. The four catalogue cards were plain `<img>` with **no** `srcset` and `loading="eager"` - that is the part that was true, and it is what changed.                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| 2   | paths `apps/web/app/[locale]/layout.tsx`, `apps/web/components/VehicleCard.tsx`    | The layout is at `apps/web/src/app/[locale]/layout.tsx`; there is no `VehicleCard.tsx`. The card is `src/components/FeaturedVehicles.tsx` and the picture slot is `src/components/VehiclePhoto.tsx`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| 3   | "check whether the project uses `output: 'export'`"                                | It does not. No `output:` key in `next.config.ts` and no `next export` anywhere in the repo or the workflows; the app is `next start` with SSG pages, middleware and API routes. `next/image` would therefore have a working optimiser here - see the next row for why it is still not used.                                                                                                                                                                                                                                                                                                                                                                                 |
| 4   | "improve loading via next/image or srcset/sizes, without touching the image files" | `next/image` is not usable under the owner's format rule, measured rather than assumed: with default settings the optimiser re-encodes to WebP/AVIF (forbidden); forcing the source format with `images: { formats: [] }` makes Next serve **JPEG bytes under an `image/apng` content type** (`curl -H 'Accept: image/webp'` on `/_next/image?...&w=384` returned `content-type: image/apng` for a file `file(1)` reads as JPEG). Importing `next/image` into the client-side card also added **5 kB** to first-load JS (122 -> 127 kB) against a gate already over its limit. Both were reverted; the card keeps a plain `<img>` and the saving comes from _when_ it loads. |
| 5   | "the bundle gate: the home page carries a declared debt (122 kB against 114)"      | Confirmed on this branch: `/[locale]` is 122 kB against a limit of 114 kB, and the gate reports **14 breaches** before and after (one real overrun plus 13 routes with no baseline in `bundle-budget.json`). This change does not add to it.                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## Method

Local, on the same 1 vCPU / 2 GB box that built the app, so these are **local
numbers**, not a production or CI claim.

- Runner: `apps/web/scripts/lighthouse-ci.mjs`, unchanged, so the readings are the
  measurement the gate takes: five runs per URL, every run counted, median per
  metric, and the "at least four of five" rule applied independently of the median.
  No warm-up, no discarded reading.
- Options: Lighthouse 13.7.0, Chrome 157.0.8103.78, `formFactor: 'mobile'`,
  `screenEmulation: { mobile: true }`, Lighthouse's default throttling, categories
  performance / accessibility / best-practices / seo.
- Server: `next build` + `next start -p 3000` from the same commit for each side;
  "before" is `origin/feat/vision-phase-a` at e569339 with no edit, "after" is the
  branch head.
- The gate script resolves `:first-vehicle` from the API, which is not running in
  this box; a five-line stub on :4000 answered `{"items":[{"id":"stub-vehicle-id"}]}`.
  Neither measured URL uses that substitution, so the stub cannot move a number.
- The five reports per URL per side were written outside the tree and deleted before
  the commit; every median below is recomputable from the five readings printed in
  the table.

## Before / after, median of five readings

| route | metric            | before (5 readings)                         | before median | after (5 readings)                          | after median | delta    |
| ----- | ----------------- | ------------------------------------------- | ------------- | ------------------------------------------- | ------------ | -------- |
| /en   | performance score | 0.49, 0.80, 0.70, 0.62, 0.78                | 0.70          | 0.69, 0.95, 0.87, 0.93, 0.89                | 0.89         | +0.19    |
| /en   | LCP               | 5046 ms, 4986 ms, 5019 ms, 5001 ms, 5002 ms | 5002 ms       | 2610 ms, 2570 ms, 2572 ms, 2571 ms, 2565 ms | 2571 ms      | -2431 ms |
| /en   | TBT               | 4136 ms, 142 ms, 445 ms, 824 ms, 217 ms     | 445 ms        | 1715 ms, 152 ms, 413 ms, 237 ms, 346 ms     | 346 ms       | -99 ms   |
| /en   | CLS               | 0 ms, 0 ms, 0 ms, 0 ms, 0 ms                | 0 ms          | 0 ms, 0 ms, 0 ms, 0 ms, 0 ms                | 0 ms         | 0 ms     |
| /en   | FCP               | 1147 ms, 1122 ms, 1148 ms, 1147 ms, 1118 ms | 1147 ms       | 1167 ms, 1114 ms, 1131 ms, 1119 ms, 1124 ms | 1124 ms      | -23 ms   |
| /en   | SI                | 4255 ms, 2486 ms, 2092 ms, 2187 ms, 1999 ms | 2187 ms       | 3654 ms, 1696 ms, 2096 ms, 1895 ms, 2033 ms | 2033 ms      | -154 ms  |
| /en   | total page weight | 1470 kB, 1470 kB, 1470 kB, 1470 kB, 1470 kB | 1470 kB       | 1329 kB, 1329 kB, 1329 kB, 1329 kB, 1329 kB | 1329 kB      | -140 kB  |
| /ar   | performance score | 0.63, 0.81, 0.73, 0.56, 0.79                | 0.73          | 0.70, 0.73, 0.81, 0.90, 0.86                | 0.81         | +0.08    |
| /ar   | LCP               | 4385 ms, 4384 ms, 4387 ms, 4387 ms, 4381 ms | 4385 ms       | 3253 ms, 3245 ms, 3244 ms, 3246 ms, 3247 ms | 3246 ms      | -1139 ms |
| /ar   | TBT               | 974 ms, 232 ms, 471 ms, 2392 ms, 289 ms     | 471 ms        | 1059 ms, 853 ms, 463 ms, 198 ms, 311 ms     | 463 ms       | -8 ms    |
| /ar   | CLS               | 0 ms, 0 ms, 0 ms, 0 ms, 0 ms                | 0 ms          | 0 ms, 0 ms, 0 ms, 0 ms, 0 ms                | 0 ms         | +0 ms    |
| /ar   | FCP               | 1133 ms, 1136 ms, 1083 ms, 1145 ms, 1138 ms | 1136 ms       | 1114 ms, 1070 ms, 1168 ms, 1127 ms, 1072 ms | 1114 ms      | -22 ms   |
| /ar   | SI                | 2079 ms, 1817 ms, 2538 ms, 2779 ms, 2319 ms | 2319 ms       | 2410 ms, 2217 ms, 1819 ms, 1812 ms, 1480 ms | 1819 ms      | -500 ms  |
| /ar   | total page weight | 1405 kB, 1405 kB, 1405 kB, 1405 kB, 1405 kB | 1405 kB       | 1405 kB, 1405 kB, 1405 kB, 1405 kB, 1405 kB | 1405 kB      | 0 kB     |

## What changed in the code

Four files, 38 insertions and 14 deletions.

1. `apps/web/src/app/globals.css` - the `@font-face` for Noto Kufi Arabic is no
   longer in the global stylesheet. It is a 140 kB file, and Chrome fetches a
   declared face that covers a glyph even when the element's own stack never names
   it: the English home page paid that download for the single word "العربية" in the
   footer language switcher. Proved by walking the text nodes of `/en`: the only
   characters Inter and Barlow Condensed cannot draw are the seven Arabic letters of
   that word, `/fonts/NotoKufiArabic.woff2` was in the network log, and
   `CSS.getPlatformFontsForNode` shows the word itself was painted in DejaVu Sans -
   the download was fetched and not used.
2. `apps/web/src/app/[locale]/layout.tsx` - the same `@font-face`, rendered as a
   `<style precedence="font-arabic">` only when `locale === 'ar'`. React hoists it
   into the head, so the Arabic pages are unchanged and the English pages no longer
   have a face to fetch. `/ar` still downloads it: there it is the body font.
3. `apps/web/src/components/VehiclePhoto.tsx` - the picture slot loads lazily by
   default (`loading="lazy"`, `fetchPriority="auto"`, `decoding="async"`) and takes a
   `priority` flag for a picture above the fold. The `eager` prop it replaced
   defaulted to `true` for every caller, so four catalogue renders (1034 kB of a
   1470 kB page) were fetched and decoded during the first paint, below the fold,
   while the hero - the element Lighthouse measures - waited. The `onError` fallback
   to the branded panel is unchanged.
4. `apps/web/src/app/[locale]/cars/[id]/page.tsx` - the car page's main gallery
   picture is the one that passes `priority`.

No image file was added, edited, resized or re-encoded. No `display_status`, no
`tokens.css`, no migration, no secret.

## Bundle budget, before and after

`node apps/web/scripts/check-bundle-budget.mjs /tmp/web-build.log apps/web/bundle-budget.json`
on the build that produced each Lighthouse run:

- before (e569339): `/[locale]` **122 kB** against limit 114 kB; shared first-load JS
  103 kB against 111 kB; **14 breaches** (that overrun plus 13 routes with no baseline).
- after (branch head): `/[locale]` **122 kB** against limit 114 kB; shared 103 kB;
  **14 breaches**, the same fourteen.

The debt is unchanged, not added to. Closing it needs the four-card band to stop
being a client component: it is `'use client'` only for its tab filter, and its
markup is the whole 15.8 kB route chunk. That is a component refactor
(server-rendered cards plus a small client control, with the tab semantics
re-checked against the axe gate), not a tweak, and it is not in this change.

## What is not verified, and why

- **The four catalogue pictures still download in full.** `loading="lazy"` did not
  keep them out of the load: Chrome fetches a lazy image that is inside its
  distance-from-viewport threshold when the check runs, and the featured band sits at
  1999 px, inside it. Page weight fell only by the 140 kB font (1470 -> 1329 kB on
  `/en`). Cutting the other 1034 kB needs one of two owner decisions: allow
  WebP/AVIF delivery through the optimiser, or allow resized JPEG derivatives to be
  committed next to the originals. Both are asset decisions the order withheld, so
  neither was taken.
- **The gate's own verdict is still FAIL.** Performance median is 0.89 on `/en`
  (threshold 0.90; 2 of 5 readings at or above it) and 0.81 on `/ar` (1 of 5). LCP is
  2571 ms and 3246 ms against 2500 ms. The improvement is large and consistent, but
  it does not meet the threshold and this report does not claim it does.
- **TBT is noise on this box.** The first reading of every set is an outlier in both
  directions (4136 ms before, 1715 ms after on `/en`): that is a cold first visitor
  on a 1 vCPU machine that is also serving the page. A median of five here is a weak
  instrument for TBT; the CI runner is the place to read it.
- **Two failures that were already there and are untouched:** accessibility 0.97
  (`link-name`: the card's picture link carries `alt=""` and `tabindex="-1"`, so it
  has no accessible name) and SEO 0.92 (`meta-description`). Both sit outside a
  performance change and are reported so they are not read as regressions.
- **Not measured on a real device.** Everything above is Lighthouse mobile emulation
  with simulated throttling on one vCPU.
