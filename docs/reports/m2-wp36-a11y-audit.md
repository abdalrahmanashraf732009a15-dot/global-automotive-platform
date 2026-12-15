# M2 WP36 — accessibility audit (WCAG 2.2 AA)

Order 042/044. Branch `feat/m2-wp36-a11y`, off `feat/vision-phase-a` at `22e8f110`. Pull request
into `feat/vision-phase-a`; nothing merged, nothing pushed to `main`.

## What this work package adds

| File                                      | What it is                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `scripts/a11y/audit.ts`                   | Runs axe-core over every page in every locale and writes the structured report. Exit code 1 on an undocumented violation. |
| `scripts/a11y/exceptions.json`            | The documented exceptions. Empty: nothing is left to document.                                                            |
| `scripts/a11y/tsconfig.json`              | The typecheck entry, so `pnpm typecheck` covers the auditor like every other script under `scripts/`.                     |
| `.github/workflows/a11y.yml`              | The separate workflow that serves the app, runs the audit on every pull request, and keeps the report as an artifact.     |
| `apps/web/src/app/globals.css`            | The fix: 24px filter rows and a 24×24 hit area around the 12px checkbox the design draws (WCAG 2.2 AA 2.5.8).             |
| `apps/web/src/components/CarsBrowser.tsx` | The three checkbox groups draw the box the control now uses, so the control keeps a visible boundary at 3.41:1.           |

The existing gate, `apps/web/scripts/axe.mjs`, is not touched. It answers "is the build red?"; this
work package needed the answer to "which page, which rule, which element, at what severity, and what
is left afterwards".

## What the audit measures

- **Pages** are enumerated from the app tree (`apps/web/src/app/[locale]`), not from a list in the
  script: every `page.tsx` is a route, so a page added later is audited without editing the auditor.
  26 routes × 2 locales = 52 page-locales, the home page included. `cars/[id]` takes the first car
  the API publishes (`/vehicles?take=1`); `[...rest]` is reached as a path that matches no page,
  which is the 404.
- **Rules**: axe-core 4.14.1 with the same tag set as the existing gate — `wcag2a`, `wcag2aa`,
  `wcag21a`, `wcag21aa`, `wcag22aa`. That includes WCAG 2.2's `target-size` (2.5.8), which is the
  rule that found the only real violations on the branch.
- **Viewport** 1280×800, headless Chrome, one tab per page. Before axe runs, the page is waited on
  until every stylesheet it links has loaded and the fonts have settled: one early run measured the
  compare page before its global stylesheet applied and reported the header links as 17px targets,
  which is a measurement fault, not a defect.
- **Failures**: the run fails when a critical, serious or moderate violation has no entry in
  `scripts/a11y/exceptions.json`, when an exception no longer matches anything (so the file cannot
  go stale or be used to hide a regression), or when a page that should have been measured was not.
  Minor violations are reported and do not fail the run. A route the audit cannot resolve (a dynamic
  segment with no value to fill it) also fails the run: a page nobody measured must not quietly
  lower the number of pages the report accounts for.

## Result

**0 critical, 0 serious, 0 moderate, 0 minor node violations across all 52 page-locales.**

| Route              | ar  | en  |
| ------------------ | --- | --- |
| `(home)`           | 0   | 0   |
| `[...rest]` (404)  | 0   | 0   |
| `about`            | 0   | 0   |
| `account`          | 0   | 0   |
| `admin`            | 0   | 0   |
| `admin/moderation` | 0   | 0   |
| `admin/parts`      | 0   | 0   |
| `admin/users`      | 0   | 0   |
| `cars`             | 0   | 0   |
| `cars/[id]`        | 0   | 0   |
| `cars/compare`     | 0   | 0   |
| `community`        | 0   | 0   |
| `contact`          | 0   | 0   |
| `dealers`          | 0   | 0   |
| `garage`           | 0   | 0   |
| `login`            | 0   | 0   |
| `markets`          | 0   | 0   |
| `privacy`          | 0   | 0   |
| `search`           | 0   | 0   |
| `services`         | 0   | 0   |
| `sign-in`          | 0   | 0   |
| `studio`           | 0   | 0   |
| `studio/compare`   | 0   | 0   |
| `studio/measure`   | 0   | 0   |
| `terms`            | 0   | 0   |
| `workshops`        | 0   | 0   |

Numbers are node violations. `cars/[id]` was measured as `/en/cars/6135c22e-fe0b-41a1-b353-9e824e3a5788`
and `/ar/cars/6135c22e-...`, the first car the seeded catalogue publishes. The full payload, per page
and per element, is `docs/reports/a11y-audit.json`, written by the audit and uploaded by the workflow
as the `a11y-audit` artifact.

## What was wrong, and the fix

Before this branch the audit found **8 serious violations on `/ar/cars` and the same 8 on `/en/cars`**,
all `target-size` (WCAG 2.2 AA 2.5.8, "Target Size (Minimum)"), all in the catalogue's filter rail:

| Element                                                                              | Measured before | Why it failed                                                |
| ------------------------------------------------------------------------------------ | --------------- | ------------------------------------------------------------ |
| `a[href$="?make=ford"]`, `honda`, `mazda`, `toyota` (and the rest of the make links) | 124 × 18.4px    | Under 24px tall, and the nearest other target was 9.5px away |
| `input[type=checkbox]` in Body type / Fuel type / Transmission                       | 12 × 12px       | Under 24×24, and 4px from its neighbour                      |

Two CSS changes, no behaviour change:

- `.cat-check2 a` and `.cat-check2 label` get `min-height: 24px`. The row grows by 5.6px; the type
  size, the 12px tick box and the column layout are untouched. The rail is 35px taller at 1280px
  (852 → 887), which is a scroll, not a reflow.
- The checkbox gets a 24×24 hit area around the box the design draws. **This is a visible change, and
  an accepted one**: the native input is now transparent (`opacity: 0`), absolutely positioned and
  stretched to 24×24 around the box, and the box itself is drawn by a `span.cat-box` in the label,
  filled with `--gap-accent` when checked. That is the pattern the make links in the same rail
  already use (`span.cat-box`, filled on the active row), so the rail draws its tick boxes one way
  instead of two. What changes on screen: the unchecked box takes `--gap-line-strong` (3.41:1 on
  white) instead of the browser's own checkbox border, and the checked box is a filled accent square
  instead of a native tick. What does not change: the 12px box, its position, the row text and the
  two-column grid. Focus still lands on the real input, so no ARIA stand-in was added; the ring is
  drawn on the box through `:focus-visible`. The boundary colour is the control-border token because
  the box is the control's own edge, not a decorative hairline (WCAG 1.4.11).

Verified visually at 1280×800 and 390×844 in both locales, with the keyboard focus ring photographed
on the focused checkbox. The only layout difference in the rail is the extra 5.6px per row.

## What the first version of the auditor got wrong

The review of the first head found two defects in the auditor itself. Both are fixed here, and they
are named because they made the first report look better than it was:

- the home page was never enumerated: the walk collected directories that hold a `page.tsx`, and the
  home page is a `page.tsx` at the root of `app/[locale]`, so `/` was missing from the denominator.
- `cars/[id]` was skipped: the resolver asked the API for `/vehicles?limit=1`, the endpoint pages
  with `take`, so the request answered 400, no car id came back, and the page was dropped.

An unresolved route now fails the run instead of being skipped, so neither defect can come back as a
quietly smaller number. The first head reported 48 page-locales; this one reports 52.

## Remaining violations

None. `scripts/a11y/exceptions.json` carries no entries, and the audit fails the build if an entry is
added and then stops matching anything.

## What axe cannot decide, and where that evidence lives

axe covers a subset of WCAG 2.2 AA. These criteria are not decided by the audit and are not claimed
as passing by it:

| Criterion                                                                     | Where it is covered                                                                                                   |
| ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| 1.4.11 non-text contrast                                                      | `pnpm check:contrast` (25 token pairings; `--gap-line-strong` 3.41:1 on white, `--gap-accent` 4.86:1)                 |
| 2.4.3 focus order, 2.4.7 focus visible                                        | `docs/a11y-keyboard-walkthrough.md` (walk-through rows, screenshots)                                                  |
| 2.4.11 focus not obscured                                                     | Not measured. No sticky overlay covers a focused control in the current layout; a real-device walk is owed.           |
| 2.5.7 dragging movements                                                      | The studio's orbit has an arrow-key alternative (walk-through S3); the drag path is not measured here.                |
| 3.2.6 consistent help, 3.3.7 redundant entry, 3.3.8 accessible authentication | Not measured. The sign-in form is a single step with `autocomplete` hints; the walk-through covers its keyboard path. |

## Coverage limits

- `account`, `garage` and the four `admin` pages are measured as a signed-out visitor sees them. The
  signed-in state of the admin console is covered by the axe checks in the `admin-e2e` job in
  `ci.yml` (AR and EN, after a real sign-in). The audit can sign in itself
  (`--login-email` / `--login-password`); this run did not, so nothing here claims the signed-in
  state was measured by this script.
- `/studio` is measured without a model, `/cars/compare` without two selected ids, and
  `/studio/compare` without builds, because the seed creates no 3D model and no build. Those
  populated states are covered by the studio specs in the same e2e job.
- One viewport (1280×800). The mobile layout is exercised by the Playwright e2e, not by this audit.

## How to run it

```bash
# with the app served (pnpm --filter @gap/api start and pnpm --filter @gap/web start)
pnpm --filter @gap/web exec tsx ../../scripts/a11y/audit.ts --base http://localhost:3000

# one locale, keeping what a previous run measured
pnpm --filter @gap/web exec tsx ../../scripts/a11y/audit.ts --only ar --resume

# a Markdown table of the same run
pnpm --filter @gap/web exec tsx ../../scripts/a11y/audit.ts --md /tmp/a11y.md
```

Exit code 0 means every measured page is clean at the failing severities; 1 means an undocumented
violation, a stale exception, an unresolved route, or a page that should have been measured and was
not; 2 means the auditor itself failed (for example the app is not answering).

## Evidence

- Report payload: `docs/reports/a11y-audit.json` (artifact `a11y-audit`, 30 days).
- Run that produced the table above: 52/52 page-locales measured (26 routes × 2 locales) on
  `feat/m2-wp36-a11y`, axe-core 4.14.1, Chrome 159 headless, 1280×800, PostgreSQL 16 with the
  seeded dataset, 75s wall clock.
- Before/after screenshots of the filter rail (1280×800 and 390×844, AR and EN) were taken from the
  same served build; the keyboard focus ring was photographed on the focused checkbox.
