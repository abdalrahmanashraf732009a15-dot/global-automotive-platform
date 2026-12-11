# Performance gate: what is measured and how the verdict is reached

> **خلاصة عربية:** سياسة بوابة الأداء: ما يُقاس في كل PR، ولماذا تُحتسب الزيارة الأولى، وكيف تُحسب النتيجة، وما المطلوب للنجاح.

The Lighthouse gate in `.github/workflows/ci.yml` (job "axe WCAG 2.2 (app + Storybook) and Lighthouse CI", step "Lighthouse CI ...") runs the URLs in `apps/web/lighthouse.config.json` on every pull request. This file states what it measures and how it decides, so a reader does not have to infer it from the script.

## The first visit is measured

The gate runs five Lighthouse passes per URL and every one of them counts. There is no warm-up pass, no unmeasured priming run and no discarded first reading: run 1 of the five is a first visit to the page, with a cold browser, the route compiled by the server on that request, and a profile that has not settled.

So the numbers the gate reports include the first-visit experience. A regression that only a first-time visitor sees is a regression this gate can fail on.

If a warm-visit measurement is wanted, it is a separate experiment. It does not feed this verdict, and adding one must not remove the first-visit reading from it.

## No reading is ever removed

A reading is never dropped to improve the result. There is no stall rule, no outlier trimming, no best-of selection, and no re-run that looks for a better set. Five readings are taken, five readings are reported, and the verdict is computed from those five.

A failed cycle is a failure with its data attached. It is not retried and it is not replaced.

## How the verdict is reached

For every gated measurement of every URL, two conditions must hold:

1. The median of the five readings meets the approved threshold.
2. At least four of the five readings meet the threshold on their own.

The second condition is independent of the first: three passing readings with a passing median is a failure. That is deliberate. A median can sit comfortably inside a budget while most individual visits miss it, and the gate is meant to catch that.

A reading Lighthouse did not produce cannot pass and cannot be skipped. If a metric is missing from any of the five reports, that measurement is incomplete and the gate fails, naming the run.

## What is gated

- Core Web Vitals: largest-contentful-paint at most 2500 ms, cumulative-layout-shift at most 0.1, total-blocking-time at most 300 ms.
- Category scores: performance at least 0.9, accessibility 1, best-practices 0.95, seo 1.

The thresholds live in `apps/web/lighthouse.config.json` and are not changed by a measurement-policy change.

## Where the evidence is

Every pass writes its own report, `lh_<slug>-run<N>.json`, with N counting 1 to 5 in the order the passes ran. All five are uploaded in the `lighthouse-reports` artifact, next to `gate-summary.json`.

`gate-summary.json` carries the commit SHA the workflow ran on, the run id and attempt, the URL list, the measurement time, the environment that produced the numbers (Node, Chrome, Lighthouse version, user agent, benchmark index, runner name, with null where a value was not available), the thresholds, and for every URL and every gated measurement the five readings with their run numbers, the median, how many readings met the threshold, and the verdict.

The job summary repeats the same numbers in a table plus a list of the five readings behind each one. Anyone can recompute a median or a count from either the summary or the artifact without taking the gate's word for it.

## Compatibility debt: the legacy check name

The CI job that runs this gate is still named `axe WCAG 2.2 (app + Storybook) and Lighthouse CI (mobile, median of 3)`. The number in that name is wrong: the gate has used five readings per URL since before this policy change, and the step that actually runs it is named correctly ("five runs per URL, median of 5, every run counted"). The job name was left alone on purpose.

The reason: a job name is the name of a required status check. Renaming the job can change the check name and quietly invalidate a required check, which would let a pull request through without the gate running. Verifying that would mean reading the repository's classic branch protection, and the automation token used for this work gets 403 from `GET /repos/{owner}/{repo}/branches/main/protection` ("Resource not accessible by personal access token"), while the repository has no rulesets (`GET /rulesets` returns an empty list). The required-check configuration therefore cannot be checked from here, and keeping the name is the safe choice.

To retire it: someone with administration read on the repository confirms which check names are required, renames the job in `.github/workflows/ci.yml`, and updates the required check list in the same change. Until then, read the step name, not the job name, when judging what this gate measures.
