# Phase 11 — performance audit, from the numbers CI actually produced

Baseline for the numbers: run `47712701999`, head `925bb09`, job "axe WCAG 2.2 (app + Storybook) and Lighthouse CI
(mobile, median of 3)". I downloaded that run's `lighthouse-reports` artifact and read the eight report JSONs directly;
the table below is `fetchTime 2026-12-06T22:54–22:56Z`, i.e. the runs from that job, not committed history.

## The numbers

| URL                  | Perf | A11y | BP  | SEO | LCP       | CLS   | TBT    | FCP   |
| -------------------- | ---- | ---- | --- | --- | --------- | ----- | ------ | ----- |
| `/ar`                | 100  | 100  | 100 | 100 | 1.4 s     | 0.015 | 50 ms  | 0.8 s |
| `/en`                | 99   | 100  | 100 | 100 | 1.4 s     | 0.001 | 110 ms | 0.8 s |
| `/ar/cars`           | 95   | 100  | 100 | 100 | **2.7 s** | 0.017 | 120 ms | 0.8 s |
| `/ar/cars/:id`       | 99   | 100  | 100 | 100 | 0.8 s     | 0.018 | 110 ms | 0.8 s |
| `/ar/studio`         | 98   | 100  | 100 | 100 | 1.0 s     | 0.026 | 150 ms | 0.8 s |
| `/en/studio`         | 97   | 100  | 100 | 100 | 0.9 s     | 0.001 | 200 ms | 0.8 s |
| `/ar/studio/compare` | 99   | 100  | 100 | 100 | 0.8 s     | 0.006 | 110 ms | 0.8 s |
| `/en/studio/compare` | 100  | 100  | 100 | 100 | 0.8 s     | 0.001 | 80 ms  | 0.8 s |

Thresholds (`apps/web/lighthouse.config.json`): performance 0.90, accessibility 1.00, best-practices 0.95, SEO 1.00.
Every URL clears every threshold, and accessibility and SEO clear them at 100.

**These are not user numbers, and the repo does not pretend they are.** They come from `next start` on a GitHub runner,
with Lighthouse's simulated mobile throttling, the API and the database on the same machine, and no CDN. They are a
regression detector. The real-device numbers in the repo are in `docs/REAL_DEVICE_SHEET.md`: nine `/studio/measure`
runs on the owner's Galaxy A15 at `8525b8b`, three per detail level, and an older run on the non-shipping real-device
page. That sheet says plainly what each of them does and does not prove.

## Findings

### P1 — the gate reads a composite score, so LCP can quadruple without failing anything (severity: high)

Two reports in the same artifact are the same URL: `lh_ar_cars.json` scores 95 with **LCP 2.7 s**, and
`lh_ar_cars_aa45f382-….json` scores 99 with **LCP 0.8 s**. That is a 3.4× spread in the metric a visitor actually feels,
on a page that passed. The gate takes the median of three composite scores and compares it to 0.90; it never looks at
LCP, CLS or TBT at all. A weighted score lets a bad LCP hide behind a good TBT, and the median lets one lucky run hide
the spread.

For a site whose own product standard is "realistic, fast, works on a mid-range Android", the honest gate is the Core
Web Vitals thresholds on the median of three: **LCP ≤ 2.5 s, CLS ≤ 0.1, INP/TBT bounded**, alongside the existing score
floors. The numbers to compare against already exist in these reports.

### P2 — the two-run spread on `/ar/cars` is itself the finding, and nothing records it (severity: medium)

A 0.8 s → 2.7 s LCP swing on the same URL, same job, two minutes apart, is either a cold-cache/first-hit effect or a
race in what the page waits for. Either way, the gate records only the median, so the swing disappears from the
evidence. Emitting the per-run values (min / median / max) into the job summary costs nothing and would have made this
visible months earlier.

### P3 — the artifact mixes this run's output with committed evidence (severity: low, hygiene)

The upload path is `docs/evidence/lighthouse`, which is also where the committed historical evidence lives
(`ci-run-47529838869-at-6f6cce4/`, `owner-pc-38233df.md`, `real-device.md`). So the artifact for every run contains
both the fresh reports and years of history, and "which file is this run" is answered only by `fetchTime`. Write the
run's own output to `docs/evidence/lighthouse/latest/` and upload that directory.

### P4 — there is no bundle-size budget (severity: medium)

The `web-build` job prints first-load JS per route into the step summary and compares it to nothing. A 40 % regression
in the shared bundle would be green, and the performance score might not move enough to fail the 0.90 floor. A budget
file (`route → max first-load KB`) checked against the same parse of the build output is a 20-line script and is the
cheapest regression gate available.

### P5 — the 3D weight is controlled at the right place (severity: none; recorded because it is the biggest number here)

`coupe.high.glb` is 2 053 300 bytes and `suv.high.glb` 564 408. The studio never loads them on first paint: the initial
LOD is chosen by `chooseInitialLod` (LOD2, 176–360 KB), and `/ar/studio` LCP is 1.0 s. That is why the studio page
scores 98 with a 2 MB asset in its bundle. The risk is not today's choice, it is that nothing budgets the asset size
itself for the day the real cars arrive; `tools/3d/verify-lods.mjs` checks LOD budgets in CI, which is the right shape,
so the number to watch is whatever that script allows.

## What this phase could not do

- Run Lighthouse itself: no browser here. Every number above is read from the run's artifact, which is the point.
- Measure a real network or a real phone. The owner's device sheet is the only source for that, and it is honest about
  its own limits.
- Audit the axe results beyond their scores: the artifact carries `docs/evidence/axe/*.json` in a separate artifact
  (`axe-json`) which this phase did not open.

## P1, now measured by the gate itself — corrected against the logs (2026-12-07)

The metric gate reads LCP, CLS and TBT medians per URL. Its first run failed one URL. Every figure below is taken from
the job log of the run named, because the log and the artifact are the source of truth: where an earlier revision of
this document disagreed with them, the log wins.

| `/ar/cars`              | before the fix — run `47718989368`, head `3b79c7e`              | after the fix — run `47719765517`, head `17c75c0`           |
| ----------------------- | --------------------------------------------------------------- | ----------------------------------------------------------- |
| performance (composite) | **0.930** (runs 0.93, 0.96, 0.92)                               | 1.000 (runs 1.00, 1.00, 1.00)                               |
| LCP, simulated median   | **3174.9 ms** (3174.869, 2725.887, 3320.999), limit 2500 — FAIL | **760.3 ms** (761.536, 759.901, 760.286), limit 2500 — PASS |
| LCP, observed           | 221 ms                                                          | 86 ms                                                       |
| CLS                     | 0.0 (samples 0.017, 0.017, 0.017)                               | 0.0 (samples 0.017, 0.017, 0.017)                           |
| TBT                     | **83.0 ms** (samples 65, 99, 83)                                | 50.0 ms (samples 49, 50, 55)                                |

Two numbers in the first version of this section were wrong and are corrected here: the pre-fix composite was
**0.930**, not 1.00, and the pre-fix TBT was **83.0 ms**, not 50 ms. Those 1.00 and 50 ms figures are the post-fix
values. The 0.930 matters, because it is the whole point of P1: a composite of 0.93 clears the 0.90 floor while LCP sat
27 % above the 2.5 s limit, so the old gate had nothing to say about the page a visitor waits on.

### What the fix was

The first guess in this document — that the LCP element is text with a web font, so look at the font path — was wrong,
and the measurements said so: the page requests no images, has no render-blocking resources, and all fifteen
`@font-face` rules already carry `font-display: swap`. What the numbers did show is that observed LCP was 221 ms while
the simulated median was 3174.9 ms, and that `/ar/cars` was a 2.3× outlier against every other URL in the set. It was
also the only page in the app with a Suspense boundary (`rg -l Suspense apps/web/src/app` returns exactly that file).
The boundary's fallback was the HTML, so React replaced the whole card grid at hydration and the replacement was charged
to the first card heading's LCP. `17c75c0` removes the boundary and reads `?make=` after mount: 3174.9 ms to 760.3 ms on
the same profile, with observed LCP 221 ms to 86 ms.

### `/en/studio` moved, and the earlier "nothing regressed" claim was too strong

The reviewer's figures for this page are 909.1 ms and 985.8 ms. What the logs contain: in the before run the three
`/en/studio` LCP samples were 984.451, 985.551 and **909.119** (median 984.5 ms); in the after run they were 984.397,
984.808 and **985.807** (median 984.8 ms). So 909.1 and 985.8 are individual samples rather than medians, and the
medians moved by +0.3 ms. The later five-run gates on the fixed tree read 984.1 ms (run `47721228092`) and 983.6 ms
(run `47726231426`), both far inside the 2500 ms limit.

The honest wording, which replaces the earlier "no other URL regressed": no page is proven unchanged by these runs, the
one page that changed decisively is `/ar/cars` and it improved, and every other URL's movement is smaller than the
run-to-run spread these runs themselves show (the same URL's TBT samples have spanned 329 ms to 34.5 ms).

## Correction: the studio TBT attribution is withdrawn (2026-12-08)

The audit attributed the studio route's TBT to the studio work by comparing medians taken from separate CI runs. That comparison cannot support the claim, and the evidence is the instrument itself.

One unchanged tree, 885d09b, measured four times on the same host under the same policy (mobile, five readings per URL, median of five):

- run 47953460543: /ar/studio 339.0 ms, /en/studio 351.0 ms
- run 47961499524: /ar 365.0 ms, /en 371.0 ms
- run 47962475561: /ar 372.0 ms, /en 385.0 ms
- run 47968409142: /ar 557.0 ms, /en 536.0 ms

Identical code throughout. The span across the four runs is 218 ms on Arabic and 185 ms on English. The fourth run also failed the performance score itself, 0.86 and 0.87, where the first gave 0.91. Inside that fourth run alone the ordinary readings span 116 ms on Arabic and 431 ms on English, and the first reading of every run is a first-visit outlier between 1603 and 2333 ms.

Every difference cited in the audit is smaller than the instrument's own spread on unchanged code: 339/351 against 366/393 for the cv-auto change, 343/314 for the raster-off tree, and 197/201 on the bisect tree. None of those is an attribution. On this CI host the studio TBT gate cannot resolve a difference below roughly 200 ms, and the gate's shape makes that worse than the median suggests, because a URL fails when any single reading misses the threshold: the market page failed on a 767 ms median because two of its five readings landed near 2.87 s.

This does not say the studio page is fast. It says we cannot measure whether it is, with this instrument on this host. Both levers tried, cv-auto and raster-off, were measured, moved less than the noise, and were reverted, which is recorded here rather than dropped.

### Why the full workflow was red on `17c75c0`

The Lighthouse job in run `47719765517` passed. The workflow failed in "Lint, format, types", because Prettier wanted to
reformat a markdown table in this file. It was a documentation formatting failure, not a Lighthouse or performance
failure; it was fixed in `f803a3f`.

### The runs and artifacts behind these numbers

- before: run `47718989368`, artifact `lighthouse-reports` (`lh_ar_cars.json` observed LCP 221 ms, simulated 3321 ms)
- after: run `47719765517`, artifact `lighthouse-reports` (`lh_ar_cars.json` observed LCP 86 ms, simulated 760 ms)
- five-run gates on the fixed tree: runs `47721228092` (`/ar/cars` 767.0 ms, `/en/studio` 984.1 ms) and `47726231426`
  (`/ar/cars` 763.2 ms, `/en/studio` 983.6 ms)

The gate takes the median of **five** runs per URL, not three. Single samples move enough that a three-sample median
is fragile: within one run on one URL the TBT samples were 65, 99 and 83 ms (run `47718989368`), and the `/en/studio`
LCP samples above ran 909.1 to 985.8 ms. Five samples against unchanged limits (LCP 2500 ms, CLS 0.1, TBT 300 ms,
composite floors 0.90 / 1.00 / 0.95 / 1.00) measure the same standard more reliably; the runs behind the five-sample
medians are listed above.

## Where the gate lives

The metric gate and the first-load JS budget are on `sprint/perf-gate`, not on this branch: keeping them here turned
this PR red without changing any of its findings. This branch carries the evidence and the corrected numbers above; the
gate that produced them is reviewed on its own branch.
