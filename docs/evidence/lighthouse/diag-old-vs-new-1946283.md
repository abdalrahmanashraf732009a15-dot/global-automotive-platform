# Lighthouse: the old harness and the new harness on the same tree, second run

- Run: https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/48025051809
- Measured tree: `19462839` (branch `diag/lighthouse-old-vs-new`). The app code in it is the pull request head's app code; the commits add only diagnostic files and this document.
- First run of the same comparison: `docs/evidence/lighthouse/diag-old-vs-new-02a6b93.md` (run 48023587966).
- One job, one runner, one build, one running app. Three arms in a fixed order: old harness (5499487, one shared Chrome), new harness (one Chrome per reading, twelve flags), control arm (one Chrome per reading, the five flags the gate used before).
- Same three pages, five readings per URL, same thresholds, median of five, four of five must pass.

Why a second run: the first run put the new arm ahead of the control arm on `/ar` while the pull request's own CI run, with the same twelve flags, had `/ar` at 0.96 to 1.00. A repeat is what separates a flag effect from run-to-run noise.

### Old harness (5499487, one shared browser) vs new harness (one browser per reading)

Old tree `194628392f5c490adb1d0b30079c9fe693ef6852`, new tree `194628392f5c490adb1d0b30079c9fe693ef6852`. Same pages, same thresholds, five readings per URL, same runner, one job.
New harness: 15 browsers, 15 distinct pids, 15 distinct profiles, independence ok. Old harness: one Chrome for all of its readings.

| URL | measurement | old readings | old median | old meet | old spread | new readings | new median | new meet | new spread |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/ar` | performance | 0.74, 1.00, 1.00, 1.00, 0.97 | 1.00 | 4 of 5 | 0.26 | 0.75, 0.75, 0.77, 0.74, 0.76 | 0.75 | 0 of 5 | 0.03 |
| `/ar` | accessibility | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/ar` | best-practices | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/ar` | seo | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/ar` | largest-contentful-paint | 1.46 s, 1.45 s, 1.44 s, 1.44 s, 2.65 s | 1.45 s | 4 of 5 | 1.21 s | 1.44 s, 1.44 s, 1.45 s, 1.45 s, 1.43 s | 1.44 s | 5 of 5 | 0.01 s |
| `/ar` | cumulative-layout-shift | 0.007, 0.015, 0.015, 0.015, 0.015 | 0.015 | 5 of 5 | 0.008 | 0.015, 0.000, 0.000, 0.015, 0.015 | 0.015 | 5 of 5 | 0.015 |
| `/ar` | total-blocking-time | 1440 ms, 64 ms, 65 ms, 72 ms, 62 ms | 65 ms | 4 of 5 | 1379 ms | 1413 ms, 1283 ms, 1025 ms, 1493 ms, 1253 ms | 1283 ms | 0 of 5 | 468 ms |
| `/en` | performance | 0.97, 0.99, 0.99, 1.00, 0.99 | 0.99 | 5 of 5 | 0.03 | 0.87, 0.99, 1.00, 1.00, 0.99 | 0.99 | 4 of 5 | 0.13 |
| `/en` | accessibility | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/en` | best-practices | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/en` | seo | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/en` | largest-contentful-paint | 1.44 s, 1.44 s, 1.44 s, 1.45 s, 1.44 s | 1.44 s | 5 of 5 | 0.00 s | 1.44 s, 1.44 s, 1.44 s, 1.44 s, 1.44 s | 1.44 s | 5 of 5 | 0.01 s |
| `/en` | cumulative-layout-shift | 0.001, 0.001, 0.001, 0.001, 0.001 | 0.001 | 5 of 5 | 0.000 | 0.001, 0.000, 0.001, 0.001, 0.000 | 0.001 | 5 of 5 | 0.001 |
| `/en` | total-blocking-time | 195 ms, 132 ms, 121 ms, 66 ms, 133 ms | 132 ms | 5 of 5 | 129 ms | 506 ms, 98 ms, 61 ms, 76 ms, 102 ms | 98 ms | 4 of 5 | 445 ms |
| `/studio` | performance | 0.87, 0.96, 0.96, 0.99, 0.96 | 0.96 | 4 of 5 | 0.12 | 0.76, 0.76, 0.77, 0.78, 0.80 | 0.77 | 0 of 5 | 0.04 |
| `/studio` | accessibility | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/studio` | best-practices | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/studio` | seo | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/studio` | largest-contentful-paint | 1.15 s, 1.07 s, 1.14 s, 1.15 s, 1.15 s | 1.15 s | 5 of 5 | 0.08 s | 1.08 s, 1.07 s, 1.07 s, 1.07 s, 1.06 s | 1.07 s | 5 of 5 | 0.02 s |
| `/studio` | cumulative-layout-shift | 0.001, 0.001, 0.001, 0.001, 0.001 | 0.001 | 5 of 5 | 0.000 | 0.001, 0.000, 0.001, 0.000, 0.000 | 0.000 | 5 of 5 | 0.001 |
| `/studio` | total-blocking-time | 515 ms, 227 ms, 211 ms, 145 ms, 238 ms | 227 ms | 4 of 5 | 370 ms | 1235 ms, 1211 ms, 1133 ms, 965 ms, 893 ms | 1133 ms | 0 of 5 | 342 ms |

#### LCP, the measurement that failed the gate

| URL | old LCP readings | old spread | new LCP readings | new spread |
| --- | --- | --- | --- | --- |
| `/ar` | 1.46 s, 1.45 s, 1.44 s, 1.44 s, 2.65 s | 1.21 s | 1.44 s, 1.44 s, 1.45 s, 1.45 s, 1.43 s | 0.01 s |
| `/en` | 1.44 s, 1.44 s, 1.44 s, 1.45 s, 1.44 s | 0.00 s | 1.44 s, 1.44 s, 1.44 s, 1.44 s, 1.44 s | 0.01 s |
| `/studio` | 1.15 s, 1.07 s, 1.14 s, 1.15 s, 1.15 s | 0.08 s | 1.08 s, 1.07 s, 1.07 s, 1.07 s, 1.06 s | 0.02 s |


#### Control arm: one browser per reading, the five flags the gate used before

This arm runs the same one-browser-per-reading harness as the new one and differs in one thing only: the seven flags that keep a fresh profile from doing first-run work are removed. It separates "the browser had just started" from "the browser started with different flags".

| URL | measurement | control readings | control median | control meet | control spread |
| --- | --- | --- | --- | --- | --- |
| `/ar` | performance | 0.75, 0.76, 0.79, 0.76, 0.79 | 0.76 | 0 of 5 | 0.04 |
| `/ar` | largest-contentful-paint | 2.72 s, 1.44 s, 1.44 s, 1.45 s, 1.44 s | 1.44 s | 4 of 5 | 1.29 s |
| `/ar` | total-blocking-time | 932 ms, 1261 ms, 906 ms, 1248 ms, 955 ms | 955 ms | 0 of 5 | 355 ms |
| `/en` | performance | 1.00, 0.97, 1.00, 0.96, 0.94 | 0.97 | 5 of 5 | 0.06 |
| `/en` | largest-contentful-paint | 1.44 s, 1.44 s, 1.44 s, 1.44 s, 1.44 s | 1.44 s | 5 of 5 | 0.00 s |
| `/en` | total-blocking-time | 65 ms, 202 ms, 49 ms, 235 ms, 297 ms | 202 ms | 5 of 5 | 248 ms |
| `/studio` | performance | 0.81, 0.78, 0.75, 0.78, 0.75 | 0.78 | 0 of 5 | 0.06 |
| `/studio` | largest-contentful-paint | 1.07 s, 1.08 s, 1.09 s, 1.07 s, 1.07 s | 1.07 s | 5 of 5 | 0.02 s |
| `/studio` | total-blocking-time | 824 ms, 1024 ms, 1334 ms, 990 ms, 1306 ms | 1024 ms | 0 of 5 | 510 ms |

Control arm gate failed: true.
Old harness gate failed: false. New harness gate failed: true.
