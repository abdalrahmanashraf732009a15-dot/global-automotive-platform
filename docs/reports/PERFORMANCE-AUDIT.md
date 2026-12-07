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
regression detector. The only real-device numbers in the repo are the owner's Galaxy A15 run in
`docs/REAL_DEVICE_SHEET.md`, and that sheet says plainly what it does and does not prove.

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

## Where the /ar/cars LCP number comes from (measured 2026-12-07, run 47718989368)

The gate reports two different numbers for the same page, and the gap between them is the finding:

| URL                | observed LCP | simulated LCP | TBT    |
| ------------------ | ------------ | ------------- | ------ |
| /ar                | 186 ms       | 1438 ms       | 44 ms  |
| /en                | 179 ms       | 1437 ms       | 107 ms |
| **/ar/cars**       | **221 ms**   | **3321 ms**   | 83 ms  |
| /ar/cars/:id       | 125 ms       | 765 ms        | 130 ms |
| /ar/studio         | 106 ms       | 986 ms        | 113 ms |
| /ar/studio/compare | 101 ms       | 762 ms        | 65 ms  |
| /en/studio         | 132 ms       | 909 ms        | 106 ms |
| /en/studio/compare | 85 ms        | 766 ms        | 90 ms  |

Observed LCP on `/ar/cars` is 221 ms. Nothing paints slowly for a real user on that page in the
lab run. The 3174.9 ms median the gate fails on is Lighthouse's simulated (Lantern) estimate, and
`/ar/cars` is a 2.3x outlier against every other URL in the set.

### The levers were checked, and they are already clean

From the same report, for `/ar/cars`: zero image requests (so no image dimensions or fetch
priority to set), zero render-blocking resources, all fifteen `@font-face` rules already carry
`font-display: swap` and the Arabic face completes in 87 ms, bootup time 0.3 s, main-thread work
0.7 s, TBT 83 ms, 328 KiB total transfer. The page has no image, font, deferral or blocking-order
work left to do.

### What correlates with the outlier

`rg -l Suspense apps/web/src/app` returns exactly one file: `apps/web/src/app/[locale]/cars/page.tsx`.
`/ar/cars` is the only page in the set with a Suspense boundary, and it is the only page whose
simulated LCP departs from the 760-1440 ms band the rest of the app sits in.

The page is prerendered, so the boundary's fallback (`<CarsListView>` with the full unfiltered
list) is what ships in the HTML, and the resolved content replaces it at hydration. The LCP element
is a card heading inside that boundary (`ul.grid > li > a.card > h2`, 334x29 px). Lantern charges
the boundary's DOM replacement to that node, which is how a 221 ms observed paint becomes a
3321 ms simulated LCP.

### The fix, measured

Removing the boundary means reading `?make=` after mount instead of through `useSearchParams`, so
the prerendered HTML is the final DOM and hydration patches nothing. Done in `17c75c0`; the page's
design note was rewritten in the same commit to describe what the code now does.

|                       | before (`3b79c7e`, run 47718989368)      | after (`17c75c0`, run 47719765517)       |
| --------------------- | ---------------------------------------- | ---------------------------------------- |
| `/ar/cars` LCP median | 3174.9 ms (3174.869, 2725.887, 3320.999) | **760.3 ms** (761.536, 759.901, 760.286) |
| `/ar/cars` CLS median | 0.017                                    | 0.017                                    |
| `/ar/cars` TBT median | 50 ms                                    | 50 ms                                    |
| `/ar/cars` scores     | perf/BP/SEO 1.00                         | perf/a11y/BP/SEO 1.00                    |

No other URL regressed in the same run: `/ar/cars/:id` 762.0 ms, `/ar/studio` 986.4 ms,
`/en/studio` 984.8 ms, both `/studio/compare` pages 760.1-761.9 ms, all with accessibility 1.00.

The fix is a 4.2x reduction on the page that failed, and it is a real change in what the browser
does (no subtree replacement at hydration), not a change in what the gate measures. The gate still
reads simulated LCP at the 2500 ms limit.

The alternative — gating observed LCP instead of simulated — would also have passed at 221 ms, but
it changes what the gate measures. Not done.

### The gate is noisy, and that is its own finding

The same tree produced two different verdicts in consecutive runs:

| Run         | SHA                   | `/ar` result                                                                                |
| ----------- | --------------------- | ------------------------------------------------------------------------------------------- |
| 47719765517 | `17c75c0`             | performance 1.00, TBT 44 ms, PASS                                                           |
| 47720340564 | `5bcc8b5` (docs only) | performance 0.870 (0.77, 0.87, 1.00), TBT median 508.5 ms (1138.049, 508.500, 38.500), FAIL |

Nothing in `5bcc8b5` touches application code. Within the failing run the three TBT samples for the
same URL span 1138 ms to 38.5 ms, a 30x spread, so the median of three on a shared runner is not a
stable estimate at a 300 ms limit. The `/ar/cars` result this gate was added for was not the failure
in that run: it passed again.

### The change this justified: five runs, same limits

`runs` in `apps/web/lighthouse.config.json` goes from 3 to 5. Every threshold is untouched: LCP
2500 ms, CLS 0.1, TBT 300 ms, and the composite floors of 0.90 / 1.00 / 0.95 / 1.00. A larger sample
against the same limits measures the same standard more reliably; it does not lower it. There is no
"two of three must fail" escape: if the median of five is over a limit, the gate is red.

The evidence for the change, in one line each: inside run 47720340564 the three TBT samples for
`/ar` spanned 1138.049 ms to 38.500 ms; `/ar` scored 1.00 with 44 ms TBT in run 47719765517 and
0.870 with a 508.5 ms median in run 47720340564, on identical application code.

Cost, measured rather than estimated: the two whole-workflow runs above took 4m26s and 4m46s. The
Lighthouse step inside them covered 8 URLs at 3 runs each in roughly 100 s, so five runs adds about
70 s to that job. The job's display name still says "median of 3"; renaming it needs a check of
branch protection's required-check names, which this token cannot read, so it is left alone and
recorded here instead.

## The first-load JS budget (added 2026-12-07)

The build job captured the `next build` route table for its job summary and nothing checked it, so a
page could grow without limit and the build stayed green. `apps/web/bundle-budget.json` now holds a
baseline per route, `apps/web/scripts/check-bundle-budget.mjs` reads the same table CI already
captures, and the web build job runs it right after the build.

Baselines, measured in run 47725235638 on `fcd0432c`, in kB of first-load JS: `/cars` 120,
`/cars/[id]` 107, `/studio` 105, `/studio/measure` 106, `/studio/compare` 103, `/admin` 103,
`/admin/users` 117, `/admin/moderation` 117, `/admin/parts` 103, `/login` 117, `/[locale]` 106,
`/_not-found` 104, the three `/api` handlers 103 each, `/icon.svg` 0, `/robots.txt` 103, and the
chunk shared by every route 103. A route may grow by `allowanceKb` (8) before the gate fails.

It fails in three ways, and the third is what makes it worth having:

1. a route above baseline + allowance;
2. a route with no baseline, so a new page cannot slip in unmeasured;
3. a log with no route table at all, so a broken build log cannot pass a gate that measured nothing.

On its first run it failed on six routes with no baseline (`/[locale]/login`, the three `/api`
handlers, `/icon.svg`, `/robots.txt`). That was the gate working, not a regression; those baselines
come from that run's own table.

The numbers are kilobytes of JavaScript parsed before first paint, not a performance score. The
`/ar/cars` LCP work above is a separate measurement and the two gates do not substitute for each
other.
