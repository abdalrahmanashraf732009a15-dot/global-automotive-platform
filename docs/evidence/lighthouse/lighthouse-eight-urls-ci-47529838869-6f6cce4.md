# Lighthouse, eight URLs, CI run 47529838869

- Measured head: `6f6cce419ea989412c7a41e77c16ace62e6929bf` (branch `evidence/lighthouse-38233df`, run#225)
- CI run: `47529838869`, job `145704334711`, step `node apps/web/scripts/lighthouse-ci.mjs`
- Run created 2026-12-05T14:19:08Z; Lighthouse fetch times start 2026-12-05T14:21:01Z
- Thresholds, from `apps/web/lighthouse.config.json` unchanged: performance 0.90, accessibility 1.00, best-practices 0.95, seo 1.00. Three runs per URL, every one of them PASS.
- Where these numbers come from: the step prints one line per URL per category, `median X (runs: a, b, c)`. The table below is that output, written by a script that reads the job log rather than typed by hand. The `lighthouse-reports` artifact of the same run (`15936563995`) holds one JSON per URL and those are the aggregated medians only, so the per-run values exist nowhere but the log.

The application code measured here is the code at `38233df`: the diff `38233df..6f6cce4` is two e2e spec files and evidence documents, no application source.

## Row 1 - CI (GitHub-hosted runner, software WebGL)

| URL | perf run 1 | perf run 2 | perf run 3 | perf median | a11y (runs) | bp (runs) | seo (runs) |
|---|---|---|---|---|---|---|---|
| `/ar` | 1.00 | 1.00 | 1.00 | 1.000 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 |
| `/en` | 1.00 | 1.00 | 1.00 | 1.000 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 |
| `/ar/cars` | 0.95 | 1.00 | 1.00 | 1.000 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 |
| `/ar/cars/45faf31d-c896-437d-8d91-e20a37e24e2d` | 0.99 | 0.99 | 0.99 | 0.990 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 |
| `/ar/studio` | 0.99 | 1.00 | 1.00 | 1.000 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 |
| `/en/studio` | 1.00 | 1.00 | 1.00 | 1.000 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 |
| `/ar/studio/compare` | 1.00 | 1.00 | 1.00 | 1.000 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 |
| `/en/studio/compare` | 1.00 | 1.00 | 1.00 | 1.000 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 | 1.00, 1.00, 1.00 |

Accessibility, best-practices and seo are 1.00 in every one of the 24 measurements (8 URLs x 3 runs) and meet their thresholds of 1.00, 0.95 and 1.00.

Performance is not 1.00 in three of the 24 runs, and this is the per-run detail a median hides:

- `/ar/cars`: runs 0.95, 1.00, 1.00
- `/ar/cars/45faf31d-c896-437d-8d91-e20a37e24e2d`: runs 0.99, 0.99, 0.99
- `/ar/studio`: runs 0.99, 1.00, 1.00

## Row 2 - Owner's device (LOCAL, build `38233df`)

Source: `lighthouse-eight-urls-LOCAL-38233df.txt` in the same artifact, and `docs/evidence/lighthouse/` on the evidence branch. Windows PC without administrator rights, `next start` on port 3000, API on 4000 with 5 seeded vehicles, headless Chrome with `--enable-unsafe-swiftshader --use-angle=swiftshader`, so WebGL was software-rendered by SwiftShader and not by a GPU.

| URL | perf median of 3 | perf last run | a11y | bp | seo |
|---|---|---|---|---|---|
| `/ar` | 0.76 | 0.77 | 1.00 | 1.00 | 1.00 |
| `/en` | 0.82 | 0.82 | 1.00 | 1.00 | 1.00 |
| `/ar/cars` | 0.73 | 0.73 | 1.00 | 1.00 | 1.00 |
| `/ar/cars/45faf31d-c896-437d-8d91-e20a37e24e2d` | 0.78 | 0.78 | 1.00 | 1.00 | 1.00 |
| `/ar/studio` | 0.73 | 0.73 | 1.00 | 1.00 | 1.00 |
| `/en/studio` | 0.73 | 0.74 | 1.00 | 1.00 | 1.00 |
| `/ar/studio/compare` | 0.81 | 0.81 | 1.00 | 1.00 | 1.00 |
| `/en/studio/compare` | 0.85 | 0.85 | 1.00 | 1.00 | 1.00 |

That file records its own limits: the last-run column comes from the eight committed JSON files, which hold the last of the three runs and not all three, so the owner's row supports no per-run verdict for performance. Its performance numbers are below 0.90 on all eight pages as measured, with no cause assigned. Accessibility, best-practices and seo are 1.00 on all eight pages there too.

## Row 3 - Reviewer sandbox

Not carried in this repository. The reviewer's own run is the source, and no per-URL values from it are recorded here, so none are restated. What we have in writing is the band 0.68-0.98, relayed to us rather than measured by us.

## Row 4 - Real device

Empty. Awaiting its data. No number in this file stands in for it.

## What these rows do not do

No row here settles any page, and no row is a verdict on any page. They were taken on three different machines under three different sets of conditions - a hosted runner with software WebGL, the owner's Windows machine with software WebGL, the reviewer's sandbox - and they disagree because of that. The real-device row is the one that will speak for the product, and it has no data yet.

Reproduce: the job log of `145704334711` in run `47529838869`.
