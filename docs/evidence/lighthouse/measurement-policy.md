# Performance gate: what is measured and how the verdict is reached

The Lighthouse gate in `.github/workflows/ci.yml` (job "axe WCAG 2.2 (app + Storybook) and Lighthouse CI", step "Lighthouse CI ...") runs the URLs in `apps/web/lighthouse.config.json` on every pull request. This file states what it measures and how it decides, so a reader does not have to infer it from the script.

## Every reading gets its own browser

The gate runs five Lighthouse readings per URL and every one of them counts. There is no warm-up pass, no unmeasured priming run and no discarded first reading.

Each reading starts its own Chrome process, with a `--user-data-dir` created empty for that reading, and the process is killed and the profile deleted before the next reading starts. The browser number, the process id and the profile directory of every reading are recorded in `gate-summary.json` and printed in the job summary next to that reading's own numbers.

That replaced one browser shared by the whole run. Before the change only the first pass of the first URL met a browser that had just started; the other passes ran in renderer and GPU processes that had been up for minutes. The same page measured 424 ms in one reading and 2867 ms in another under the same settings, which is how the four-of-five rule came to fire on pull requests whose change was not the cause.

If a warm-visit measurement is wanted, it is still a separate experiment. It does not feed this verdict, and adding one must not remove any of the five readings from it.

## What is isolated, and what is not

A fresh process with an empty profile isolates:

- the browser process itself: a new renderer, GPU, network service and utility process per reading, and no renderer that has been up for minutes;
- the profile: HTTP cache, cookies, service workers, GPU shader cache, compiled-code cache, back/forward cache, session and storage state, all empty when the reading starts;
- everything held in the previous browser's memory: compiled JS, layout and style state, the previous page's documents;
- the DevTools target: Lighthouse attaches to a browser that has just started, not to a new tab inside a warm one;
- the browser start-up cost: every reading pays it, not only the first.

It does not isolate:

- **the server.** The same Next.js process answers every reading. Its routes are compiled on the first request and cached after that, so reading 1 pays for route compilation and readings 2 to 5 do not. Its in-memory caches are shared by all five.
- **the operating system page cache.** After the first reading the served HTML, JS and CSS are in RAM, and a later reading can be faster for that reason alone.
- **the resolver and the network path.** The system DNS cache, the loopback or proxy path and any upstream or CDN cache are shared by every reading.
- **the machine.** Same CPU, same memory bandwidth, same load from other processes, same thermal state. The Lighthouse benchmark index still moves between readings, and it is recorded for each one.
- **Lighthouse itself.** Same version, same simulated throttling settings, same Node process.
- **the Chrome binary and its shared libraries.** Same build, already in the page cache after reading 1.

So a reading is a fresh browser with an empty profile. It is **not** a fully cold visit, and the gate does not report it as one. What it removes is the defect that made the readings incomparable: a browser that had been running for the length of the whole run. What remains is runner variance, which is why the gate still takes five readings and still requires four of them to pass.

Both lists live in `apps/web/scripts/chrome-session.mjs` (`ISOLATED` and `NOT_ISOLATED`) and are written into the job summary from there, so the summary cannot claim more isolation than the measurement has.

## No reading is ever removed

A reading is never dropped to improve the result. There is no stall rule, no outlier trimming, no best-of selection, and no re-run that looks for a better set. Five readings are taken, five readings are reported, and the verdict is computed from those five.

A failed cycle is a failure with its data attached. It is not retried and it is not replaced.

## How the verdict is reached

For every gated measurement of every URL, two conditions must hold:

1. The median of the five readings meets the approved threshold.
2. At least four of the five readings meet the threshold on their own.

The second condition is independent of the first: three passing readings with a passing median is a failure. That is deliberate. A median can sit comfortably inside a budget while most individual visits miss it, and the gate is meant to catch that.

A reading Lighthouse did not produce cannot pass and cannot be skipped. If a metric is missing from any of the five reports, that measurement is incomplete and the gate fails, naming the run. A reading whose browser did not start, or whose Lighthouse call threw, is recorded the same way: `ok: false`, its error, no report, and the measurement it belonged to is incomplete.

The isolation is checked as well. If two readings report the same process id or the same profile directory, the browser per reading did not happen; that is recorded under `measurement.problems` and fails the gate, because a measurement that did not isolate what it claims to isolate is not one to take a verdict from.

## What is gated

- Core Web Vitals: largest-contentful-paint at most 2500 ms, cumulative-layout-shift at most 0.1, total-blocking-time at most 300 ms.
- Category scores: performance at least 0.9, accessibility 1, best-practices 0.95, seo 1.

The thresholds live in `apps/web/lighthouse.config.json` and are not changed by a measurement-policy change.

## Where the evidence is

Every pass writes its own report, `lh_<slug>-run<N>.json`, with N counting 1 to 5 in the order the passes ran. All five are uploaded in the `lighthouse-reports` artifact, next to `gate-summary.json`.

`gate-summary.json` carries the commit SHA the workflow ran on, the tree the reports actually describe (`commit.checkedOutSha`, read from the checkout with `git rev-parse HEAD`), the run id and attempt, the URL list, the measurement time, the environment that produced the numbers (Node, Chrome, Lighthouse version, user agent, benchmark index, runner name, with null where a value was not available), the thresholds, and for every URL and every gated measurement the five readings with their run numbers, the median, how many readings met the threshold, and the verdict.

Its `measurement` block is the record of how the numbers were taken: one browser per reading, the Chrome flags, the profile root, how many readings were planned, how many produced a report, how many browsers were launched, how many distinct process ids and profile directories were seen, the isolation check and its problems, and the two lists above.

Under each URL, `readings` holds one record per reading: its run number, the URL, the browser number (counted across the whole gate), the pid, the profile directory, whether the kernel's argv for that pid really carries that profile, the DevTools port, the launch and close timestamps, whether the process exited and the profile was removed, the report file, the SHA, the benchmark index and that reading's own numbers. A reading whose browser did not start has `ok: false`, its error, and no report.

The job summary repeats the same numbers in a table, lists the five readings behind each one, then lists every reading with the browser, pid and profile that produced it, and closes with the two isolation lists. Anyone can recompute a median or a count from either the summary or the artifact without taking the gate's word for it.

## Compatibility debt: the legacy check name

The CI job that runs this gate is still named `axe WCAG 2.2 (app + Storybook) and Lighthouse CI (mobile, median of 3)`. The number in that name is wrong: the gate has used five readings per URL since before this policy change, and the step that actually runs it is named correctly ("five runs per URL, median of 5, every run counted"). The job name was left alone on purpose.

The reason: a job name is the name of a required status check. Renaming the job can change the check name and quietly invalidate a required check, which would let a pull request through without the gate running. Verifying that would mean reading the repository's classic branch protection, and the automation token used for this work gets 403 from `GET /repos/{owner}/{repo}/branches/main/protection` ("Resource not accessible by personal access token"), while the repository has no rulesets (`GET /rulesets` returns an empty list). The required-check configuration therefore cannot be checked from here, and keeping the name is the safe choice.

To retire it: someone with administration read on the repository confirms which check names are required, renames the job in `.github/workflows/ci.yml`, and updates the required check list in the same change. Until then, read the step name, not the job name, when judging what this gate measures.
