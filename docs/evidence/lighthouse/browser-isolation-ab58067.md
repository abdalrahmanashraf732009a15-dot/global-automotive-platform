# One browser per reading: the isolation evidence

- Harness commit measured: `ab58067109a4727f7502bf7ae5210ed4ef5fb961` (branch `perf/lighthouse-fresh-browser-per-reading`)
- Machine: this sandbox, linux-x64, Node `v22.23.5`, `Google Chrome 157.0.8103.78`, Lighthouse `13.7.0`
- Pages: two static pages (`/ar`, `/en`) served by `python3 -m http.server 8000`, with a stand-in API on `:4000` that returns one vehicle id, because `lighthouse-ci.mjs` resolves `:first-vehicle` before it measures anything
- Run: the real `apps/web/scripts/lighthouse-ci.mjs`, the real Chrome, the real Lighthouse, 2 URLs x 5 readings = 10 readings

The app itself was not built for this run: the Next.js app needs Postgres, migrations, a seed and a production build, and none of that is needed to show that each reading is its own browser process with its own profile. What this file proves is the isolation and the record, not the performance of the product pages.

## The ten readings

| URL | reading | browser | pid | profile | profile in that pid's argv | report | LCP | perf | outcome |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/ar` | 1 | 1 | 2210 | `lh-profile-pK4d8C` | yes | `lh_ar-run1.json` | 792.2 ms | 1.00 | counted |
| `/ar` | 2 | 2 | 2409 | `lh-profile-Vc5L1C` | yes | `lh_ar-run2.json` | 789.5 ms | 1.00 | counted |
| `/ar` | 3 | 3 | 2602 | `lh-profile-8EGXVw` | yes | `lh_ar-run3.json` | 793.1 ms | 1.00 | counted |
| `/ar` | 4 | 4 | 2799 | `lh-profile-TNd4OA` | yes | `lh_ar-run4.json` | 786.4 ms | 1.00 | counted |
| `/ar` | 5 | 5 | 2991 | `lh-profile-rDqx3a` | yes | `lh_ar-run5.json` | 788.7 ms | 1.00 | counted |
| `/en` | 1 | 6 | 3187 | `lh-profile-xjIORk` | yes | `lh_en-run1.json` | 788.1 ms | 1.00 | counted |
| `/en` | 2 | 7 | 3383 | `lh-profile-7mRCT0` | yes | `lh_en-run2.json` | 792.8 ms | 1.00 | counted |
| `/en` | 3 | 8 | 3580 | `lh-profile-Gz82k0` | yes | `lh_en-run3.json` | 784.9 ms | 1.00 | counted |
| `/en` | 4 | 9 | 3777 | `lh-profile-Pj9dWn` | yes | `lh_en-run4.json` | 796.0 ms | 1.00 | counted |
| `/en` | 5 | 10 | 3973 | `lh-profile-22Imm5` | yes | `lh_en-run5.json` | 788.3 ms | 1.00 | counted |

The gate verdict for the run: `failed: false`, exit code 0, every gated measurement PASS in both URLs.

## The proof that each reading was its own browser

1. **A distinct process and a distinct profile per reading.** `measurement.browsersLaunched = 10`, `distinctPids = 10`, `distinctProfiles = 10`, `independence = ok`. The harness checks this itself: two readings that report the same pid or the same profile directory are recorded under `measurement.problems` and fail the gate.
2. **The kernel's own argv, not the argument list the harness passed.** For every reading the harness reads `/proc/<pid>/cmdline` and records whether that process really carries `--user-data-dir=<its profile>`: `profileAttached: true` in all 10 readings.
3. **An independent sampler watching `/proc` while the run went on** (`chrome-samples.jsonl`, 458 samples every 0.2 s over 94.88 s):
   - the largest number of distinct profiles alive at the same instant was **1**, so two readings never overlapped;
   - a browser process had between 2 and 5 child processes (its renderer, GPU, network and utility processes), which is what "a browser, not a tab" looks like from the outside;
   - at most 3 pids carried the same profile in one sample: the browser process plus children that inherit the flag, not two browsers;
   - 345 of 458 samples found a browser running, the rest are the gaps between readings.
4. **Every browser was closed and every profile deleted before the next reading started.** `exited: true` and `profileRemoved: true` in all 10 readings, and the profile directories in the table above no longer exist.
5. **Tests.** `node --test scripts/run-stats.test.mjs scripts/run-measure.test.mjs scripts/lighthouse-format.test.mjs scripts/chrome-session.test.mjs`: 42 tests, 42 pass, 0 skipped, including:
   - `every reading gets its own browser, closed before the next reading starts`: the launch, Lighthouse and close events come in the order 1, 2, 3, 4, 5 with no overlap;
   - `each reading is a separate process with its own empty profile`: the profile directory is empty when the browser starts, and the kernel argv of the pid carries it;
   - `closing a reading kills its process and deletes its profile`: the pid is gone and the directory is gone;
   - `a browser that will not start is a failed reading, not a retry and not a replacement`, `a Lighthouse that throws is a failed reading, and the next reading still runs`, `a reading that returns no report is refused rather than counted`;
   - `two readings are two real Chrome processes with two real profiles`: the same checks against the Chrome on this machine, not against a stand-in.

## What is isolated, and what is not

A fresh process with an empty profile isolates:

- the browser process: a new OS process per reading, so a new renderer, GPU, network service and utility process, and no renderer that has been up for minutes
- the profile: a new user-data-dir per reading, empty when the process starts and deleted when it exits
- the browser-side caches that live in the profile: HTTP cache, cookies, service workers, GPU shader cache, compiled-code cache, back/forward cache, session and storage state
- everything held in the previous browser process memory: compiled JS, layout and style state, the previous page documents
- the DevTools target: Lighthouse attaches to a browser that has just started, not to a new tab inside a warm one
- the browser start-up cost: every reading pays it, not only the first one

It does not isolate:

- the server: the same Next.js process answers every reading, with its routes already compiled after the first request and its own in-memory caches. Reading 1 still pays for route compilation; the other readings do not
- the operating system page cache: the served HTML, JS and CSS bytes are warm in RAM after the first reading
- the resolver and the network path: the system DNS cache, the loopback or proxy path and any upstream or CDN cache are shared by every reading
- the machine: same CPU, same memory bandwidth, same load from other processes, same thermal state. The Lighthouse benchmark index still moves between readings
- Lighthouse itself: same version, same simulated throttling, same Node process
- the Chrome binary and its shared libraries: same build, already in the page cache after reading 1

So a reading is a fresh browser with an empty profile. It is **not** a fully cold visit, and neither the harness nor the job summary calls it one. The two lists above are the constants `ISOLATED` and `NOT_ISOLATED` in `apps/web/scripts/chrome-session.mjs`; the job summary prints them from there, so the summary cannot claim more isolation than the measurement has.

## What this run does not prove

- **It does not reproduce the 424 ms / 2867 ms spread.** That spread came from the app pages, where a renderer that has been up for minutes has already compiled and warmed the JS. A static page has almost nothing to warm. The old harness (commit `5499487`) on the same two pages gives `/ar` LCP 803.3 ms, 779.1 ms, 778.8 ms, 752.4 ms, 777.0 ms and `/en` 776.6 ms, 751.2 ms, 752.2 ms, 753.2 ms, 772.6 ms, so on a page with nothing to warm the two harnesses agree. That is the expected result, and it is not evidence that the defect was absent on the app pages.
- **It is one run on one machine.** The ten readings are a record of what the harness did, not a statistical claim about how much variance a browser per reading removes.
- **It is not a measurement of the product.** No number here says anything about the performance of `/ar`, `/en`, `/studio` or the car pages.

## What it costs

The same ten readings on the same page took 96.2 s with a browser per reading and 63.6 s with the shared browser, about 3.2 s per reading for starting and tearing a browser down. The CI job measures 8 URLs x 5 readings today (11 x 5 once #121 adds its paths), so the job grows by roughly two minutes. The alternative was a gate that fails on changes that are not the cause, which costs more than two minutes.

## How to reproduce

```bash
# a page to measure and a stand-in API for :first-vehicle
python3 -m http.server 8000 -d <dir with ar/index.html and en/index.html> &
python3 <stand-in api on :4000 returning one vehicle id> &
# the harness, from a directory where `lighthouse` resolves
node apps/web/scripts/lighthouse-ci.mjs <config with baseUrl http://localhost:8000 and reportDir tmp/proof-reports>
```

The console log of the run is `harness-console-ab58067.txt`, the old harness's log is `old-harness-console-5499487.txt`, the artifact is `gate-summary.json`, and the `/proc` samples are `chrome-samples.jsonl`. The ten per-reading Lighthouse reports (`lh_ar-run1.json` and so on) are not committed: each is about 365 KB of Lighthouse's own JSON for a static page, and every number taken from them is in the table above and in `gate-summary.json`.
