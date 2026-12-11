# Lighthouse baseline, VISION stabilisation phase 9

Measured against a real production build served on a local port. Nothing in the product was
changed to move a score: this phase measures and writes down what the numbers are, plus the
order in which they should be repaired.

## What was measured

| Item    | Value                                                                                                         |
| ------- | ------------------------------------------------------------------------------------------------------------- |
| Branch  | `chore/lighthouse`, cut from `origin/feat/vision-phase-a` at `e56933929f421efb0223c3a059d59837190a3f3e`       |
| Date    | 11 Dec 2026, 22:30 to 22:33 Africa/Cairo (20:30 to 20:33 UTC)                                                 |
| Tooling | Node v22.23.5, pnpm 10.9.0, Next.js 15.5.29, Lighthouse 12.6.1, LHCI 0.15.1, Chrome 157.0.8103.78 headless    |
| Config  | `.lighthouserc.json`: 3 runs per URL, assertions as the phase order specifies                                 |
| URLs    | `http://localhost:3000/` and `http://localhost:3000/ar`                                                       |
| Preset  | Lighthouse mobile: 4x CPU slowdown, throttled network (1,474 Kbps down, 150 ms RTT), Moto G Power emulation   |
| Host    | 1 vCPU, about 2 GB RAM, no GPU. WebGL runs through SwiftShader with the same Chrome flags the CI harness uses |
| Server  | `pnpm --filter @gap/web build`, then `pnpm --filter @gap/web start` on port 3000                              |

`/` answers 307 and redirects to `/en`, which is the locale middleware's default locale. LHCI
follows the redirect, so the first row below is the English home page and its report records the
final URL as `http://localhost:3000/en`.

Commands, in this order:

```
pnpm install --frozen-lockfile
pnpm --filter @gap/web build
pnpm --filter @gap/web start
CHROME_PATH=/usr/bin/google-chrome npx --yes @lhci/cli@0.15.1 autorun
```

The build completed with no error, `next start` was ready in 887 ms, `/ar` returned 200 with 89 KB
of HTML and its own title, and the run produced 6 LHRs. The measurements are therefore of a page
that actually served.

## Scores

Three readings per page, in the order Lighthouse ran them.

| Page  | Category       | Run 1 | Run 2 | Run 3 | Target (this config) |
| ----- | -------------- | ----: | ----: | ----: | -------------------- |
| `/en` | performance    |  0.40 |  0.41 |  0.67 | 0.80, warn           |
| `/en` | accessibility  |  0.97 |  0.97 |  0.97 | 0.90, error          |
| `/en` | best-practices |  1.00 |  1.00 |  1.00 | 0.90, warn           |
| `/en` | seo            |  0.92 |  0.92 |  0.92 | 0.90, warn           |
| `/ar` | performance    |  0.72 |  0.46 |  0.46 | 0.80, warn           |
| `/ar` | accessibility  |  0.97 |  0.97 |  0.97 | 0.90, error          |
| `/ar` | best-practices |  1.00 |  1.00 |  1.00 | 0.90, warn           |
| `/ar` | seo            |  0.92 |  0.92 |  0.92 | 0.90, warn           |

`autorun` exited 0. Accessibility, best practices and SEO cleared their thresholds on both pages;
performance did not, and no run on either page reached 0.80.

Two readings of the same six numbers, because the difference matters:

- **Against the targets in this baseline config** (performance 0.8, accessibility 0.9, best
  practices 0.9, SEO 0.9): one category below target, performance, on both pages.
- **Against the repo's existing CI gate** (`apps/web/lighthouse.config.json`: performance 0.9,
  accessibility 1.0, best practices 0.95, SEO 1.0): all four categories are below target on both
  pages, the same readings judged by the stricter bar the project already set for itself.

### Core metrics

| Page  | Metric | Run 1 | Run 2 | Run 3 |
| ----- | ------ | ----: | ----: | ----: |
| `/en` | FCP    | 2,791 | 2,750 | 2,792 |
| `/en` | LCP    | 6,528 | 6,418 | 6,677 |
| `/en` | TBT    | 2,567 | 2,542 |   178 |
| `/en` | CLS    |     0 |     0 | 0.000 |
| `/ar` | FCP    | 2,139 | 2,153 | 2,147 |
| `/ar` | LCP    | 5,540 | 5,448 | 5,436 |
| `/ar` | TBT    |   180 | 4,708 | 4,578 |
| `/ar` | CLS    | 0.000 |     0 |     0 |

FCP and LCP are in milliseconds. Total page weight was 1,470 KiB on `/en` and 1,405 KiB on `/ar`,
over 25 and 23 requests.

## Categories below target, and the plan to fix them

The plan is ordered by expected effect on the score, and it is grounded in what the reports
actually attribute the loss to. Nothing here was applied in this phase.

1. **Catalogue card images (~990 KiB of the page weight).** Four JPEGs on the home page's catalogue
   band are served at 232 to 297 KB each: `car-mitsubishi-xpander-hl-2026-sa`, `car-renault-duster-eg`,
   `car-mercedes-benz-c-class-c-180-2026-eg`, `car-mg-cyberster-eg`, all under `apps/web/public/cars/`.
   Lighthouse estimates 194 to 261 KB recoverable per file from serving them at the size they are
   drawn, and 128 to 163 KB per file from a modern format. On a 1.6 Mbps profile that is the
   single largest saving available. Plan: serve AVIF/WebP with a real `srcset` and `sizes`, and
   lazy-load the cards below the fold.
2. **Render-blocking CSS (estimated 870 to 1,290 ms).** Two stylesheets are on the critical path,
   `dde5c954583c000e.css` (19.9 KB gzipped, 114 KB raw) and `f956b964aa80f578.css` (2.2 KB). Plan:
   inline the above-the-fold rules into the document, load the rest as a non-blocking stylesheet,
   and check how much of the main sheet the home page actually uses (Lighthouse reports 15.7 KB of
   unused rules in it).
3. **Main-thread work and long tasks.** Total main-thread work was 4.0 to 4.2 s, script bootup
   1.2 s, with 10 long tasks on `/en` and 14 on `/ar`. One chunk carries 11.7 KB of legacy
   JavaScript even though `browserslist` targets Chrome 111 and above. Plan: find which client
   components the home page really needs on first paint (the featured-vehicle cards, the brand
   logos and the hero are the candidates), defer the rest, and drop the legacy bundle for the
   declared browser set.
4. **LCP is a paint-order problem, not an image-weight problem.** The LCP element is the hero
   image, `img.hero-photo` (`hero-ltr-mobile-780.webp` is 18 KB, `hero-rtl-mobile-780.webp` similar),
   already marked `fetchpriority="high"`. It paints 3.5 to 3.9 s after FCP, so the loss is in
   discovery and in front of the image rather than in its bytes. Plan: add a `rel="preload"
as="image"` link for the chosen hero file with its `media`/`imagesrcset`, and confirm the
   `picture` element is not selecting a larger candidate than the layout needs.
5. **Accessibility 0.97: four links with no accessible name.** The failing audit is `link-name`,
   on the catalogue cards' media links (`a.vehcard-media`, `tabindex="-1"`), which wrap an image
   whose alt text is not read because the link itself carries no name. This clears the 0.9 target
   in this config but misses the repo's own 1.0 gate. Plan: give each media link an `aria-label`
   from the car's own record, or take it out of the accessibility tree in a way the card's other
   link keeps the card reachable.
6. **SEO 0.92: no meta description.** The failing audit is `meta-description` on both locales.
   Plan: one description per locale, in the message files rather than in the page.
7. **Back/forward cache, score 0, two failure reasons.** Worth reading the two reasons before
   enabling anything, since a bfcache win does not move any of the four scores above.

## Report links

The two public reports LHCI uploaded (`temporary-public-storage`). Each is the run LHCI treats as
representative for its URL, so its performance figure is the run closest to the median FCP and
TTI, not the best of the three:

- `/en`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1797021179868-35122.report.html
- `/ar`: https://storage.googleapis.com/lighthouse-infrastructure.appspot.com/reports/1797021180370-40363.report.html

Both links were fetched back after upload: HTTP 200, and each report's own `finalUrl` is the page
named here.

## What these numbers are and are not

- **They are container numbers.** 1 vCPU and software WebGL. A CI runner with 4 vCPUs will read
  higher on the same commit. The baseline is a floor for this machine and a comparable reference
  for the next run on the same kind of host, not a claim about production.
- **TBT is the unstable metric here.** On `/ar` it read 180 ms and then 4,708 and 4,578 ms on the
  same page and the same build; on `/en` 2,567, 2,542 and 178 ms. On one core the Lighthouse
  process and the page compete for the same CPU. FCP (2,139 to 2,792 ms) and LCP (5,436 to 6,677 ms)
  were stable across all six runs, so the LCP finding above is the durable one and any single TBT
  reading is not.
- **LHCI's default assertion aggregation is optimistic.** For a `minScore` assertion it compares
  the best reading of the three, which is where the `0.67` (`/en`) and `0.72` (`/ar`) in the
  assertion output come from. The conclusion does not depend on it, since every reading is below
  0.80, but if the baseline should be judged on the middle reading the assert block needs
  `"aggregationMethod": "median"`. This phase left the config exactly as ordered.
- **The existing gate is unchanged.** `apps/web/lighthouse.config.json` and
  `apps/web/scripts/lighthouse-ci.mjs` still run five readings per URL, take the median, and hold
  the stricter thresholds. This `.lighthouserc.json` is a baseline harness and does not replace
  them, and its 3 runs and 0.8 performance target must not be read as a relaxation of the gate.
