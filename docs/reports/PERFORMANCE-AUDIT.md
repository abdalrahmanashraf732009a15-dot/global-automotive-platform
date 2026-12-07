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

## P1, now measured by the gate itself (this is the important part)

`sprint/vision-data-quality` now gates the Core Web Vitals on their own median (`lighthouse.config.json`
`metricThresholds`: LCP ≤ 2500 ms, CLS ≤ 0.1, TBT ≤ 300 ms). On its first run the new gate failed one URL:

```
/ar/cars largest-contentful-paint: median 3174.9 ms (runs: 3174.869, 2725.887, 3320.999) limit 2500 ms FAIL
```

Every other URL passed with margin: `/ar` LCP 1440.8 ms, CLS 0.015, TBT 118.1 ms. So the cars list page carries a
**~3.2 s LCP on emulated mobile in all three runs**, and the composite score it earns is still ≥ 0.90, which is exactly
the blind spot P1 described: the page passed for months while the metric a visitor feels was 70 % over the "good"
threshold.

I did not raise the limit to make the job green. The standard is 2.5 s at p75; the page is at 3.2 s at the median of
three emulated runs; the honest state is a red job that names the URL and the number. What to fix on that page is a
separate question (it renders no images, so the LCP element is text with a web font — the font loading path is the
first place to look).

Consequence for the artifact PR: the last run that is 8/8 green is `925bb09` (run `47712701999`). The run on `3b79c7e`
is 7/8, and the one failure is this finding.

## Gate placement (revised 2026-12-07)

The metric gate itself lives on `sprint/perf-gate`, not on this branch: keeping it here turned
PR #70 (the evidence PR) red without changing any of its findings. The numbers it produced are
recorded above and are unchanged. This branch keeps only the gate-free evidence.
