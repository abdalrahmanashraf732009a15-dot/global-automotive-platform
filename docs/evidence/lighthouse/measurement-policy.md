# Performance gate: what is measured

The Lighthouse gate in `.github/workflows/ci.yml` (job "axe WCAG 2.2 (app + Storybook) and Lighthouse CI", step "Lighthouse CI ...") runs the URLs in `apps/web/lighthouse.config.json` on every pull request. This file states what it measures, so a reader does not have to infer it from the script.

## The first visit is measured

The gate runs five Lighthouse passes per URL and every one of them counts. There is no warm-up pass, no unmeasured priming run and no discarded first reading: run 1 of the five is a first visit to the page, with a cold browser, the route compiled by the server on that request, and a profile that has not settled.

So the number the gate reports includes the first-visit experience. A regression that only a first-time visitor sees is a regression this gate can fail on.

If a warm-visit measurement is wanted, it is a separate experiment. It does not feed this verdict, and adding one must not remove the first-visit reading from it.

## What is gated

- Core Web Vitals: largest-contentful-paint at most 2500 ms, cumulative-layout-shift at most 0.1, total-blocking-time at most 300 ms.
- Category scores: performance at least 0.9, accessibility 1, best-practices 0.95, seo 1.

The thresholds live in `apps/web/lighthouse.config.json` and are not changed by a measurement-policy change.

## Where the evidence is

The gate uploads its Lighthouse reports in the `lighthouse-reports` artifact and repeats the numbers in the job summary, so the result can be read without downloading anything.
