# Performance deep dive, VISION stabilisation phase 10

A diagnosis of where the home pages' performance goes, measured on the branch's own build and on
the phase 9 Lighthouse baseline. **Nothing was optimised in this PR.** No product code, stylesheet,
image or config was changed, and no score was moved. The only additions are this report and
`scripts/perf-analyze.ts`, the script that produced its numbers.

- Branch: `chore/perf-deep-dive`, cut from `origin/feat/vision-phase-a` at `e569339`.
- Baseline it reads: phase 9 (`chore/lighthouse`, PR #146), measured on the same commit.
- Host used for the build and the measurements: 1 vCPU, ~2 GB RAM, no GPU.

Reproduce every number here with:

```
pnpm install --frozen-lockfile
pnpm --filter @gap/web build > /tmp/web-build.log 2>&1
node --experimental-strip-types scripts/perf-analyze.ts \
  --lh-report https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1797021179868-35122.report.html \
  --lh-report https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1797021180370-40363.report.html \
  --build-log /tmp/web-build.log
```

The two `--lh-report` URLs are the public LHCI reports phase 9 uploaded; the script pulls the LHR out
of each report page, so the Lighthouse section is read from the same JSON the phase 9 report cites,
not retyped.

## 1. Baseline summary (phase 9)

`docs/reports/lighthouse-baseline.md` is not on `feat/vision-phase-a`: it lives on `chore/lighthouse`
(PR #146), unmerged. The numbers below are that report's, and the per-page readings were re-read from
its published LHRs for this analysis.

| Page              | Run 1 | Run 2 | Run 3 | Target in `.lighthouserc.json` |
| ----------------- | ----: | ----: | ----: | ------------------------------ |
| `/en` performance |  0.40 |  0.41 |  0.67 | 0.80, warn                     |
| `/ar` performance |  0.72 |  0.46 |  0.46 | 0.80, warn                     |

Accessibility 0.97, best practices 1.00 and SEO 0.92 on both pages. No run on either page reached
0.80, and against the repo's own stricter gate (`apps/web/lighthouse.config.json`: performance 0.9)
every reading is below target.

Core metrics of the LHR each report treats as representative:

| Page  |   FCP |   LCP |      TBT | CLS | Speed Index | Page weight | Requests |
| ----- | ----: | ----: | -------: | --: | ----------: | ----------: | -------: |
| `/en` | 2.8 s | 6.5 s | 2,570 ms |   0 |       5.4 s |   1,470 KiB |       25 |
| `/ar` | 2.2 s | 5.4 s | 4,710 ms |   0 |       4.0 s |   1,405 KiB |       23 |

Lighthouse 12.6.1, mobile preset, CPU slowdown x4, simulated throttling (1,474 Kbps, 150 ms RTT).
Reports: [`/en`](https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1797021179868-35122.report.html),
[`/ar`](https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1797021180370-40363.report.html).

Phase 9 also recorded that TBT on this host swings by more than an order of magnitude between runs of
the same build (`/ar`: 180, 4,708, 4,578 ms), while FCP and LCP stayed stable. That matters for the
recommendations below: LCP is the durable reading, a single TBT number is not.

## 2. What the build actually ships

### 2.1 Catalogue photographs

`apps/web/public/cars`, measured by `scripts/perf-analyze.ts` (section 1 of its output):

| Measure         | Value                    |
| --------------- | ------------------------ |
| files           | 54                       |
| total           | 13,260,694 B (12.65 MiB) |
| smallest        | 170,445 B (166.5 KiB)    |
| median          | 250,281 B (244.4 KiB)    |
| mean            | 245,568 B (239.8 KiB)    |
| largest         | 299,359 B (292.3 KiB)    |
| over 200 KiB    | 47 of 54                 |
| under 100 KiB   | 0                        |
| formats         | `.jpg` 54 of 54          |
| width range     | 1,326 to 1,672 px        |
| height range    | 601 to 937 px            |
| bytes per pixel | 0.191                    |

Largest five:

| file                                                  |   bytes |   KiB | pixels   |  B/px |
| ----------------------------------------------------- | ------: | ----: | -------- | ----: |
| car-mercedes-benz-glc-200-4matic-2027-eg-c7bdc724.jpg | 299,359 | 292.3 | 1672x855 | 0.209 |
| car-mitsubishi-xpander-hl-2026-sa-f14adb74.jpg        | 296,854 | 289.9 | 1672x885 | 0.201 |
| car-lexus-es-250-awd-2025-ca-da961e54.jpg             | 295,097 | 288.2 | 1672x937 | 0.188 |
| car-audi-q7-2026-de-3f82d630.jpg                      | 293,829 | 286.9 | 1672x937 | 0.188 |
| car-audi-q3-35-tfsi-2025-de-96de182f.jpg              | 285,757 | 279.1 | 1672x898 | 0.190 |

How they reach the page: `VehiclePhoto` (`apps/web/src/components/VehiclePhoto.tsx`) renders a plain
`<img src>` with `width`/`height` read from the JPEG header, `object-fit: cover`, and
`loading={eager ? 'eager' : 'lazy'}` whose default is `eager`. There is no `srcset`, no `sizes` and
no `next/image` anywhere in `apps/web/src`. The home page's catalogue band draws four of these files
and requests all four during first load.

The four files on `/en` are 1,034.1 KiB of the page's 1,470 KiB: **70% of the home page's weight is
four photographs, each drawn in a card a few hundred CSS pixels wide from a 1,672 px source.**

### 2.2 Per-route JavaScript from `next build`

| Measure                                            | Value  |
| -------------------------------------------------- | ------ |
| routes in the table                                | 33     |
| first-load JS shared by all                        | 103 kB |
| budget for the shared chunk (`bundle-budget.json`) | 111 kB |

Heaviest routes by first-load JS:

| route                  | route JS | first-load JS | limit (baseline + 8) | state       |
| ---------------------- | -------: | ------------: | -------------------: | ----------- |
| /[locale]/dealers      |  22.3 kB |        141 kB |                 none | no baseline |
| /[locale]/workshops    |  12.7 kB |        131 kB |                 none | no baseline |
| /[locale]/cars         |  4.62 kB |        123 kB |               128 kB | within      |
| **/\[locale\] (home)** |  15.8 kB |    **122 kB** |           **114 kB** | **over**    |
| /[locale]/login        |  1.55 kB |        120 kB |               125 kB | within      |
| /[locale]/sign-in      |    888 B |        119 kB |                 none | no baseline |
| /[locale]/cars/compare |   3.4 kB |        109 kB |                 none | no baseline |
| /[locale]/cars/[id]    |  1.55 kB |        108 kB |               115 kB | within      |

Running the repo's own gate (`node apps/web/scripts/check-bundle-budget.mjs`) on this build reports
**14 breaches**: the home route at 122 kB against a 114 kB limit, and 13 routes that have no baseline
in `bundle-budget.json` at all (`/dealers`, `/workshops`, `/sign-in`, `/markets`, `/about`,
`/account`, `/community`, `/contact`, `/garage`, `/privacy`, `/services`, `/terms`, `/cars/compare`).
This is the same failure the CI "Bundle budget" step reports on `feat/vision-phase-a`; the gate is
telling the truth about a stale budget file, not about a regression in this PR.

Heaviest client chunks on disk (53 chunks, 2,050.7 KiB raw in total):

| chunk                                                 | raw KiB | gzip KiB |
| ----------------------------------------------------- | ------: | -------: |
| static/chunks/6284d963.2e75e9017ad9a8db.js (three.js) |   665.9 |    166.9 |
| static/chunks/app/\[locale\]/dealers/page-*.js        |   220.3 |     22.1 |
| static/chunks/framework-*.js                          |   213.9 |     67.0 |
| static/chunks/3090-*.js (shared)                      |   169.6 |     45.4 |
| static/chunks/8267c3ce-*.js (shared)                  |   169.0 |     53.1 |
| static/chunks/app/\[locale\]/page-*.js (home)         |    43.4 |     15.5 |

The three.js chunk is not in the home page's initial load: the `/en` run requested 10 scripts, none
of them 665.9 kB. It is 166.9 KiB gzipped whenever a studio route loads it.

### 2.3 What sits in front of first paint

From the LHRs, per page:

| Resource kind | `/en`                | `/ar`                |
| ------------- | -------------------- | -------------------- |
| stylesheets   | 2 files, 21.6 KiB    | 2 files, 21.6 KiB    |
| fonts         | 3 files, 228.6 KiB   | 2 files, 162.2 KiB   |
| scripts       | 10 files, 139.3 KiB  | 10 files, 139.3 KiB  |
| images        | 5 files, 1,052.7 KiB | 5 files, 1,052.0 KiB |

- **Render-blocking stylesheets:** `dde5c954583c000e.css` (19.5 KiB transferred, 111.7 KiB raw,
  19.0 KiB gzipped) and `f956b964aa80f578.css` (2.2 KiB). Lighthouse puts 323 ms of blocking on them
  on `/en` and 318 ms on `/ar`, and estimates 1,460 ms and 810 ms of savings respectively. 15 KiB of
  the big sheet is unused CSS on the home page.
- **Fonts in the critical chain:** the chain goes document → `dde5c954583c000e.css` → font files.
  `/en` pulls `Inter.woff2` 66.3 KiB, `NotoKufiArabic.woff2` 140.0 KiB and
  `BarlowCondensed-700.woff2` 22.3 KiB, all at `VeryHigh` priority. `/ar` pulls `NotoKufiArabic`
  140.0 KiB and `BarlowCondensed-700` 22.3 KiB. **The English page downloads the 140 KiB Arabic face
  for one string:** the only Arabic text on `/en` is the nav's language link
  (`apps/web/messages/en.json`, `nav.language: "العربية"`), and `--gap-font-display` in
  `packages/ui/src/tokens.css` lists `'Noto Kufi Arabic'` as its fallback.
- **Scripts:** 10 files, 451,886 B raw, 139.3 KiB on the wire. The route table's 122 kB for the home
  page is gzipped first-load JS for the route and the shared chunk; the network figure is higher
  because it also carries the runtime chunks (`webpack`, `main-app`, `error`, `global-error`) and
  per-request overhead. `legacy-javascript` estimates 11 KiB
  recoverable from `3090-*.js` even though `browserslist` targets Chrome 111 and up.
- **LCP:** the element is the hero image `section.hero > div.hero-media > picture > img.hero-photo`
  on both pages, and its own file is small: 18.5 KiB on `/en`, 17.8 KiB on `/ar`.

| LCP phase        |              `/en` |              `/ar` |
| ---------------- | -----------------: | -----------------: |
| TTFB             |        473 ms (7%) |        468 ms (9%) |
| Load delay       |       658 ms (10%) |        235 ms (4%) |
| Load time        |        262 ms (4%) |        189 ms (3%) |
| **Render delay** | **5,136 ms (79%)** | **4,557 ms (84%)** |

Main-thread work: 7.5 s on `/en` (`Other` 5,100 ms, script evaluation 1,085 ms, style and layout
706 ms, parse and compile 340 ms) with 14 long tasks, the largest a single 3,838 ms task starting at
713 ms. `/ar`: 8.8 s total, 15 long tasks, largest 4,665 ms starting at 2,265 ms. The LCP render
delay and that one long task are the same window.

### 2.4 Corrections to the assumptions in the order

| Assumption                                    | Measured                                                               |
| --------------------------------------------- | ---------------------------------------------------------------------- |
| "24 generated images, 5.9 MB total, all JPEG" | 54 files, 12.65 MiB, all JPEG. Four of them are on the home page.      |
| "/[locale] is 122 kB (limit 114 kB)"          | Confirmed: 122 kB against 106 + 8 kB.                                  |
| "1 vCPU, high variance"                       | Confirmed, and worse than stated: TBT ranged 180 to 4,708 ms on `/ar`. |

## 3. Hypotheses, each with the way to test it

None of these were tested in this PR beyond the reading already in section 2.

**H1. The catalogue photographs are the largest recoverable weight, and it is resolution, not
compression.** The files are already compressed hard (0.191 bytes per pixel), so the loss is that a
1,672 px source is drawn a few hundred CSS pixels wide with no `srcset`.
_Measure:_ add `srcset`/`sizes` at 2x the drawn width and an AVIF/WebP source, then compare
`total-byte-weight`, `uses-responsive-images` and `modern-image-formats` in the LHR. Expected
ceiling, from Lighthouse on the current files: 890 KiB from drawing at the right size and 569 KiB
from a modern format, overlapping rather than additive.
_Falsified if:_ the two estimates stay above 200 KiB after the change, or LCP does not move (see H2).

**H2. The LCP loss is render delay, not the hero image.** 79% (`/en`) and 84% (`/ar`) of LCP is
render delay, and the hero file is 18.5 KiB with `fetchpriority="high"` already set.
_Measure:_ add `<link rel="preload" as="image" imagesrcset=... imagesizes=...>` for the chosen hero
file, then read the four LCP phases again. If TTFB + load delay + load time fall but render delay
stays ~5 s, the image is not the lever.
_Falsified if:_ render delay drops below 1 s from the preload alone.

**H3. One long task on the home page is what holds the first paint.** A single 3,838 ms (`/en`) /
4,665 ms (`/ar`) `Unattributable` task covers the render-delay window, and `Other` in the main-thread
breakdown accounts for 5,100 / 5,858 ms of it.
_Measure:_ record a Chrome trace on the same host and attribute the task to its call frames; then, on
a scratch branch, remove the home page's client components one at a time (featured cards, brand
strip, hero) and compare TBT and the `long-tasks` count across 5 runs each, which is what
`apps/web/scripts/lighthouse-ci.mjs` already does per URL.
_Falsified if:_ the task is inside a third-party or browser-internal path that no component removal
changes.

**H4. A single TBT reading is not a measurement on this host.** Same build, same page: 180 to 4,708 ms.
_Measure:_ 5 runs per page, report median and p95, and compare medians across commits only; repeat
once on a 4 vCPU runner to see how much of the TBT is the host.
_Falsified if:_ p95 and median sit within 15% of each other across 5 runs, in which case a single
reading would have been enough.

**H5. The render-blocking stylesheet costs about a third of a second per page.** 19.5 KiB
transferred, 111.7 KiB raw, 15 KiB of it unused on the home page, 323 ms of blocking reported.
_Measure:_ inline the above-the-fold rules into the document and load the rest as a non-blocking
sheet; compare FCP, LCP and the `render-blocking-resources` saving estimate.
_Falsified if:_ FCP moves by less than 100 ms while total CSS bytes stay the same.

**H6. The 140 KiB Arabic face should not be on the English page.** It is fetched at `VeryHigh`
priority on `/en`; the only Arabic string there is the nav language label.
_Measure:_ give the Arabic `@font-face` a `unicode-range` that excludes Latin-only pages, or render
that one label in a Latin string; then read the font bytes on `/en` from the network panel. Expect
228.6 KiB of fonts on `/en` to fall to ~88.6 KiB.
_Falsified if:_ the face is still requested with the Arabic label gone, which would mean another
element pulls it in.

**H7. The 11 KiB legacy bundle is dead weight for the declared browsers.** `browserslist` targets
Chrome/Edge/Firefox 111+ and Safari 16.4+, and `legacy-javascript` still finds 11 KiB in `3090-*.js`.
_Measure:_ inspect the `polyfills` chunk contents and the browserslist-driven build; compare first-load
JS with the legacy path disabled.
_Falsified if:_ the 11 KiB comes from a dependency that the modern build cannot drop.

**H8. The budget gate is stale, not the code.** 13 routes have no baseline and the home route is 16 kB
above its 106 kB baseline.
_Measure:_ the gate itself (`node apps/web/scripts/check-bundle-budget.mjs`) already reports 14
breaches on an untouched `feat/vision-phase-a` build, so this is confirmed rather than open. The open
question is which number the owner wants: refresh the baselines to today's route set, or treat the
home route's growth as a defect to shrink first.

## 4. Recommendations, in order of expected effect

Every item below is **not executed in this PR**.

| #   | Recommendation                                                                                                      | Expected effect                                                                                                                                                                    | Status                  |
| --- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| 1   | Serve catalogue photographs at their drawn size, with AVIF/WebP and `srcset`/`sizes`; keep the JPEG as the fallback | Up to ~890 KiB (size) and ~569 KiB (format) per home page, overlapping; 1,034 KiB of the 1,470 KiB page is four of these files, and the same folder feeds `/cars` and `/cars/[id]` | Not executed in this PR |
| 2   | Find and split the single 3.8 to 4.7 s long task on the home page                                                   | LCP render delay is 79 to 84% of a 5.4 to 6.5 s LCP; this is the largest lever on the score                                                                                        | Not executed in this PR |
| 3   | Stop eager-loading every card photograph; lazy-load the cards below the fold                                        | Removes up to 4 requests / ~1 MiB from first load on the home page                                                                                                                 | Not executed in this PR |
| 4   | Inline the above-the-fold CSS and defer the 111.7 KiB sheet                                                         | ~320 ms of render blocking per page, 15 KiB of it unused                                                                                                                           | Not executed in this PR |
| 5   | Preload the hero image with `imagesrcset`/`imagesizes`                                                              | Up to ~658 ms of load delay on `/en`                                                                                                                                               | Not executed in this PR |
| 6   | Keep the 140 KiB Arabic face off Latin-only pages (`unicode-range` or a per-locale face)                            | ~140 KiB and one critical-chain request on `/en`                                                                                                                                   | Not executed in this PR |
| 7   | Refresh `bundle-budget.json` for the current 33-route set, or shrink the home route back under 114 kB first         | Makes the CI gate meaningful again; it currently fails on `feat/vision-phase-a` itself                                                                                             | Not executed in this PR |
| 8   | Drop the legacy polyfill path for the declared browsers                                                             | ~11 KiB of script, less parse and compile work                                                                                                                                     | Not executed in this PR |

Ordering is by measured weight and by what the LHRs attribute the loss to. Items 1 and 2 are close in
size but not in kind: 1 is bytes on the wire, 2 is time before first paint, and the LCP phase split
says 2 is what the score is actually paying for.

## 5. Metrics to follow after each change

Take all four on the same host, same build, same Lighthouse preset, and record the build sha the
server reports in `x-gap-build-sha` so a reading can never be attributed to the wrong commit.

| Metric                  | Definition                                                     | How                                                                                              |
| ----------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| LCP                     | median of 5 runs per page, with the min and max recorded       | `apps/web/scripts/lighthouse-ci.mjs`, 5 runs per URL, median per category and per Core Web Vital |
| TBT                     | median of 5 runs and p95 across them                           | same runs; keep the raw LHRs, not only the summary                                               |
| First-load JS per route | the `next build` route table, compared to `bundle-budget.json` | `node apps/web/scripts/check-bundle-budget.mjs /tmp/web-build.log apps/web/bundle-budget.json`   |
| Page weight             | `total-byte-weight` plus the per-type breakdown                | `node --experimental-strip-types scripts/perf-analyze.ts --lh-report <url>`                      |

A change is only a win when the median moves and the p95 does not get worse; on this host TBT alone
cannot tell those apart.

## What this report does not cover

- Only `/en` and `/ar` were measured. `/cars`, `/cars/[id]`, `/dealers` and `/workshops` carry the
  heaviest route JS (123 to 141 kB first-load) and the same photographs, and none of them has a
  Lighthouse reading yet.
- The measurements are container numbers on 1 vCPU with software WebGL, not production numbers.
- No field data (CrUX or RUM) exists for this site yet.
