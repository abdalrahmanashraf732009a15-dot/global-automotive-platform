# Lighthouse: the old harness and the new harness on the same tree

- Run: https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/actions/runs/48023587966
- Measured tree: `02a6b93fdd201438ef13d7e02892f34a683a1e33` (branch `diag/lighthouse-old-vs-new`). The app code in it is the pull request head's app code; the commit adds only the diagnostic files (a copy of the old harness, three configs, the compare script and the workflow).
- Pull request: https://github.com/abdalrahmanashraf732009a15-dot/global-automotive-platform/pull/125
- One job, one runner, one build, one running app. Three arms, in this order: old harness (5499487, one shared Chrome), new harness (one Chrome per reading, twelve flags), control arm (one Chrome per reading, the five flags the gate used before).
- Same three pages, five readings per URL, same thresholds, median of five, four of five must pass.

### Old harness (5499487, one shared browser) vs new harness (one browser per reading)

Old tree `02a6b93fdd201438ef13d7e02892f34a683a1e33`, new tree `02a6b93fdd201438ef13d7e02892f34a683a1e33`. Same pages, same thresholds, five readings per URL, same runner, one job.
New harness: 15 browsers, 15 distinct pids, 15 distinct profiles, independence ok. Old harness: one Chrome for all of its readings.

| URL | measurement | old readings | old median | old meet | old spread | new readings | new median | new meet | new spread |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/ar` | performance | 0.70, 0.99, 0.97, 1.00, 0.97 | 0.97 | 4 of 5 | 0.30 | 0.91, 0.87, 0.80, 0.89, 0.96 | 0.89 | 2 of 5 | 0.16 |
| `/ar` | accessibility | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/ar` | best-practices | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/ar` | seo | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/ar` | largest-contentful-paint | 1.45 s, 1.44 s, 2.65 s, 1.44 s, 2.64 s | 1.45 s | 3 of 5 | 1.21 s | 1.44 s, 1.43 s, 1.44 s, 1.44 s, 1.43 s | 1.44 s | 5 of 5 | 0.01 s |
| `/ar` | cumulative-layout-shift | 0.000, 0.015, 0.015, 0.015, 0.015 | 0.015 | 5 of 5 | 0.015 | 0.000, 0.006, 0.007, 0.000, 0.000 | 0.000 | 5 of 5 | 0.007 |
| `/ar` | total-blocking-time | 3261 ms, 103 ms, 33 ms, 41 ms, 48 ms | 48 ms | 4 of 5 | 3228 ms | 382 ms, 517 ms, 862 ms, 457 ms, 230 ms | 457 ms | 1 of 5 | 632 ms |
| `/en` | performance | 1.00, 0.96, 1.00, 0.95, 0.99 | 0.99 | 5 of 5 | 0.05 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/en` | accessibility | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/en` | best-practices | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/en` | seo | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/en` | largest-contentful-paint | 1.44 s, 2.72 s, 1.44 s, 2.72 s, 1.43 s | 1.44 s | 3 of 5 | 1.29 s | 1.44 s, 1.44 s, 1.44 s, 1.44 s, 1.44 s | 1.44 s | 5 of 5 | 0.00 s |
| `/en` | cumulative-layout-shift | 0.001, 0.001, 0.001, 0.001, 0.001 | 0.001 | 5 of 5 | 0.000 | 0.000, 0.001, 0.001, 0.000, 0.000 | 0.000 | 5 of 5 | 0.001 |
| `/en` | total-blocking-time | 47 ms, 109 ms, 43 ms, 110 ms, 93 ms | 93 ms | 5 of 5 | 68 ms | 76 ms, 74 ms, 50 ms, 52 ms, 64 ms | 64 ms | 5 of 5 | 26 ms |
| `/studio` | performance | 0.84, 1.00, 0.98, 0.99, 0.99 | 0.99 | 4 of 5 | 0.16 | 0.79, 0.80, 0.78, 0.80, 0.82 | 0.80 | 0 of 5 | 0.04 |
| `/studio` | accessibility | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/studio` | best-practices | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/studio` | seo | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/studio` | largest-contentful-paint | 1.14 s, 1.14 s, 1.14 s, 1.14 s, 1.14 s | 1.14 s | 5 of 5 | 0.01 s | 1.15 s, 1.14 s, 1.15 s, 1.14 s, 1.15 s | 1.15 s | 5 of 5 | 0.01 s |
| `/studio` | cumulative-layout-shift | 0.001, 0.001, 0.001, 0.001, 0.001 | 0.001 | 5 of 5 | 0.000 | 0.001, 0.000, 0.000, 0.000, 0.000 | 0.000 | 5 of 5 | 0.001 |
| `/studio` | total-blocking-time | 622 ms, 82 ms, 152 ms, 123 ms, 128 ms | 128 ms | 4 of 5 | 540 ms | 948 ms, 871 ms, 1048 ms, 863 ms, 725 ms | 871 ms | 0 of 5 | 323 ms |

#### LCP, the measurement that failed the gate

| URL | old LCP readings | old spread | new LCP readings | new spread |
| --- | --- | --- | --- | --- |
| `/ar` | 1.45 s, 1.44 s, 2.65 s, 1.44 s, 2.64 s | 1.21 s | 1.44 s, 1.43 s, 1.44 s, 1.44 s, 1.43 s | 0.01 s |
| `/en` | 1.44 s, 2.72 s, 1.44 s, 2.72 s, 1.43 s | 1.29 s | 1.44 s, 1.44 s, 1.44 s, 1.44 s, 1.44 s | 0.00 s |
| `/studio` | 1.14 s, 1.14 s, 1.14 s, 1.14 s, 1.14 s | 0.01 s | 1.15 s, 1.14 s, 1.15 s, 1.14 s, 1.15 s | 0.01 s |


#### Control arm: one browser per reading, the five flags the gate used before

This arm runs the same one-browser-per-reading harness as the new one and differs in one thing only: the seven flags that keep a fresh profile from doing first-run work are removed. It separates "the browser had just started" from "the browser started with different flags".

| URL | measurement | control readings | control median | control meet | control spread |
| --- | --- | --- | --- | --- | --- |
| `/ar` | performance | 0.99, 0.99, 0.97, 0.88, 0.98 | 0.98 | 4 of 5 | 0.11 |
| `/ar` | largest-contentful-paint | 1.43 s, 1.44 s, 1.44 s, 1.44 s, 1.44 s | 1.44 s | 5 of 5 | 0.01 s |
| `/ar` | total-blocking-time | 95 ms, 118 ms, 199 ms, 476 ms, 181 ms | 181 ms | 4 of 5 | 381 ms |
| `/en` | performance | 1.00, 1.00, 1.00, 1.00, 1.00 | 1.00 | 5 of 5 | 0.00 |
| `/en` | largest-contentful-paint | 1.44 s, 1.44 s, 1.44 s, 1.43 s, 1.43 s | 1.44 s | 5 of 5 | 0.00 s |
| `/en` | total-blocking-time | 79 ms, 39 ms, 43 ms, 72 ms, 51 ms | 51 ms | 5 of 5 | 40 ms |
| `/studio` | performance | 0.82, 0.81, 0.80, 0.78, 0.78 | 0.80 | 0 of 5 | 0.04 |
| `/studio` | largest-contentful-paint | 1.15 s, 1.14 s, 1.14 s, 1.14 s, 1.15 s | 1.14 s | 5 of 5 | 0.02 s |
| `/studio` | total-blocking-time | 746 ms, 790 ms, 847 ms, 1028 ms, 970 ms | 847 ms | 0 of 5 | 282 ms |

Control arm gate failed: true.
Old harness gate failed: true. New harness gate failed: true.
