# i18n, RTL and accessibility audit (Phase 6)

Branch `chore/i18n-a11y`, cut from `feat/vision-phase-a` at `e5693392`. Everything below was measured on this
branch at commit **`d7588d32`** — the three commits that carry the helper, the accessibility fix and the audit
script; this report is the commit after it. The branch is not merged and nothing was deployed from it.

Run on 2026-12-11 at 22:38 EET (20:38Z), in the project container: Node v22.23.5, pnpm 10.9.0, Google Chrome
157.0.8103.78, axe-core 4.14.1, Next 15 production build served by `next start` on `http://localhost:3000`.

Two parts, both run by `scripts/audit-i18n-a11y.sh`:

1. **Inventory** — every `dir=` and `lang=` occurrence in `apps/web`, from a real `grep -rn` with path and line.
2. **axe-core** — `runOnly: wcag2a, wcag2aa, wcag21a, wcag21aa, wcag22aa` in headless Chrome, against `/ar` and
   `/en`, and against the 28 public routes listed in Part 2.

Reproduce (the script builds and starts its own server when nothing answers on `BASE`, and stops it afterwards):

```bash
bash scripts/audit-i18n-a11y.sh                                   # /ar and /en
AXE_PATHS=/ar,/en,/ar/cars,/en/cars bash scripts/audit-i18n-a11y.sh
AXE_JSON_OUT=/tmp/axe.json bash scripts/audit-i18n-a11y.sh        # full axe payload, with the measured commit
SKIP_AXE=1 bash scripts/audit-i18n-a11y.sh                        # inventory only
```

## Part 1 — `dir=` and `lang=` inventory

**72 `dir=` occurrences** and **10 `lang=` occurrences** in `apps/web` (excluding `node_modules` and `.next`).
Two of the 72 `dir=` hits are prose in comments (`src/components/werks/Mixed.tsx:10`, `src/components/werks/Icons.tsx:109`),
so 70 are real attributes. Of the attributes, 4 are computed (`dir={…}`: the two footer language links, the locale
layout's `<html>` and its language switch, three of them now the shared `dirFor`), 6 are `dir="auto"` on dealer and
workshop names, and the rest are literal `dir="ltr"` on figures, phone numbers and Latin-script spec chips inside the
Arabic pages — the pattern that keeps a number or a brand name from reordering inside an RTL line.

| file                                       | `dir=`      |
| ------------------------------------------ | ----------- |
| `src/components/CarsBrowser.tsx`           | 8           |
| `src/app/[locale]/markets/page.tsx`        | 8           |
| `src/app/[locale]/studio/page.tsx`         | 7           |
| `src/components/MeasureRunner.tsx`         | 6           |
| `src/components/WorkshopsBrowser.tsx`      | 5           |
| `src/components/DealersBrowser.tsx`        | 5           |
| `src/components/StudioViewer.tsx`          | 4           |
| `src/components/FeaturedVehicles.tsx`      | 4           |
| `src/components/BuildCompare.tsx`          | 3           |
| `src/app/[locale]/cars/[id]/page.tsx`      | 3           |
| `src/components/werks/Mixed.tsx`           | 2           |
| `src/components/SiteFooter.tsx`            | 2           |
| `src/app/global-error.tsx`                 | 2           |
| `src/app/[locale]/sign-in/page.tsx`        | 2           |
| `src/app/[locale]/login/page.tsx`          | 2           |
| `src/app/[locale]/layout.tsx`              | 2           |
| `src/components/werks/Icons.tsx`           | 1 (comment) |
| `src/components/SectionScaffold.tsx`       | 1           |
| `src/components/CompareBoard.tsx`          | 1           |
| `src/app/[locale]/studio/measure/page.tsx` | 1           |
| `src/app/[locale]/not-found.tsx`           | 1           |
| `src/app/[locale]/garage/page.tsx`         | 1           |
| `public/real-device/index.html`            | 1           |

Not counted above: **23 `[dir='rtl']` attribute selectors** in `apps/web/src/app/globals.css` (the stylesheet mirrors
the layout under them) and the `[lang="en"]` selector in `apps/web/e2e/public.spec.ts`. Those are selectors, not
attributes on rendered elements.

### Every `dir=` occurrence, path and line

```
src/components/FeaturedVehicles.tsx:184:                      <span dir="ltr">
src/components/FeaturedVehicles.tsx:213:                      <span dir="ltr">{specChip(v, labels)}</span>
src/components/FeaturedVehicles.tsx:233:                      <span dir="ltr">{thirdChip(v, labels)}</span>
src/components/FeaturedVehicles.tsx:239:                      dir="ltr"
src/components/CompareBoard.tsx:364:                              <span className="cmp-val" dir="ltr">
src/components/StudioViewer.tsx:1104:          <span className="note" dir="ltr" style={{ fontSize: 13 }}>
src/components/StudioViewer.tsx:1199:            <p aria-live="polite" dir="ltr">
src/components/StudioViewer.tsx:1204:            <p aria-live="polite" dir="ltr" data-debug-stats="1">
src/components/StudioViewer.tsx:1231:                dir="ltr"
src/components/werks/Mixed.tsx:10: * wrapped in <bdi dir="ltr" lang="en">: isolated from the Arabic around it, and
src/components/werks/Mixed.tsx:23:    <bdi dir="ltr" lang="en">
src/components/werks/Icons.tsx:109:/** The chevron a link carries. The stylesheet mirrors it under [dir='rtl']. */
src/components/SectionScaffold.tsx:44:              <b dir="ltr">{s.value}</b>
src/components/SiteFooter.tsx:99:            dir={dirFor(locale)}
src/components/SiteFooter.tsx:109:            dir={dirFor(other)}
src/components/CarsBrowser.tsx:394:                      <span dir="ltr">{g}</span>
src/components/CarsBrowser.tsx:413:            <p className="cat-range-ends" dir="ltr">
src/components/CarsBrowser.tsx:554:                          <span dir="ltr">{v.year}</span>
src/components/CarsBrowser.tsx:559:                            out as "s 0-100 8.4". A <bdi dir="ltr"> keeps each chip in
src/components/CarsBrowser.tsx:564:                            <bdi dir="ltr">{v.powerHp == null ? '—' : `${v.powerHp} HP`}</bdi>
src/components/CarsBrowser.tsx:567:                            <bdi dir="ltr">
src/components/CarsBrowser.tsx:572:                            <bdi dir="ltr">
src/components/CarsBrowser.tsx:586:                              <bdi dir="ltr">{v.price.text}</bdi>
src/components/BuildCompare.tsx:66:                    <span dir="ltr">{r.slotId.slice(0, 8)}</span>
src/components/BuildCompare.tsx:72:                    <span dir="ltr">{(r.optionA ?? r.materialA ?? '—').slice(0, 8)}</span>
src/components/BuildCompare.tsx:77:                    <span dir="ltr">{(r.optionB ?? r.materialB ?? '—').slice(0, 8)}</span>
src/components/DealersBrowser.tsx:136:          <b dir="ltr">{results.length}</b> <span>{t('countLabel')}</span>
src/components/DealersBrowser.tsx:227:                      <h3 dir="auto">{d.name}</h3>
src/components/DealersBrowser.tsx:228:                      <p className="ws-card-place" dir="auto">
src/components/DealersBrowser.tsx:232:                        <p className="ws-card-place" dir="auto">
src/components/DealersBrowser.tsx:248:                          <a href={`tel:${d.phone}`} dir="ltr">
src/components/WorkshopsBrowser.tsx:158:          <b dir="ltr">{results.length}</b> <span>{t('countLabel')}</span>
src/components/WorkshopsBrowser.tsx:210:                      <h3 dir="auto">{w.name}</h3>
src/components/WorkshopsBrowser.tsx:211:                      <p className="ws-card-place" dir="auto">
src/components/WorkshopsBrowser.tsx:215:                        <p className="ws-card-place" dir="auto">
src/components/WorkshopsBrowser.tsx:231:                          <a href={`tel:${w.phone}`} dir="ltr">
src/components/MeasureRunner.tsx:365:                  dir="ltr"
src/components/MeasureRunner.tsx:406:                  dir="ltr"
src/components/MeasureRunner.tsx:420:            <p dir="ltr" style={{ fontSize: 12, wordBreak: 'break-word' }}>
src/components/MeasureRunner.tsx:450:              {labels.gpu}: <span dir="ltr">{result.gpu}</span>
src/components/MeasureRunner.tsx:456:              {labels.screen}: <span dir="ltr">{result.screen}</span>
src/components/MeasureRunner.tsx:462:          <pre dir="ltr" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', fontSize: 12 }}>
src/app/[locale]/markets/page.tsx:155:          <b>{t('availableNow')}:</b> <span dir="ltr">{markets.join(' · ')}</span>
src/app/[locale]/markets/page.tsx:286:                          <span dir="ltr">{rows.length}</span> {t('vehicles')}
src/app/[locale]/markets/page.tsx:288:                          <span dir="ltr">{new Set(rows.map((v) => v.make)).size}</span>{' '}
src/app/[locale]/markets/page.tsx:305:                  <dd dir="ltr">{inMarket.length}</dd>
src/app/[locale]/markets/page.tsx:309:                  <dd dir="ltr">{makes.length}</dd>
src/app/[locale]/markets/page.tsx:371:                        {v.year ? <small dir="ltr">{v.year}</small> : null}
src/app/[locale]/markets/page.tsx:372:                        {v.powerHp != null ? <small dir="ltr">{v.powerHp} HP</small> : null}
src/app/[locale]/markets/page.tsx:373:                        <em dir="ltr">{v.priceText}</em>
src/app/[locale]/garage/page.tsx:88:            <b dir="ltr">{s.value}</b>
src/app/[locale]/sign-in/page.tsx:55:            <b dir="ltr">{workshopCount.toLocaleString('en-US')}</b>
src/app/[locale]/sign-in/page.tsx:59:            <b dir="ltr">{dealerCount.toLocaleString('en-US')}</b>
src/app/[locale]/not-found.tsx:23:      <h1 dir="ltr">404</h1>
src/app/[locale]/layout.tsx:138:    <html lang={locale} dir={dirFor(locale)}>
src/app/[locale]/layout.tsx:208:                  dir={otherDir}
src/app/[locale]/studio/page.tsx:225:                        <b dir="ltr">{m.value}</b>
src/app/[locale]/studio/page.tsx:250:                      <dd dir="ltr">{r.value}</dd>
src/app/[locale]/studio/page.tsx:255:                    <dd dir="ltr">{demo('costTotalValue')}</dd>
src/app/[locale]/studio/page.tsx:413:                      <span className="studio-wheel-price" dir="ltr">
src/app/[locale]/studio/page.tsx:431:                      <span dir="ltr">{a.price}</span>
src/app/[locale]/studio/page.tsx:460:                <strong data-placeholder="true" dir="ltr">
src/app/[locale]/studio/page.tsx:471:                  <li key={a.id} dir="ltr">
src/app/[locale]/studio/measure/page.tsx:17:        <code dir="ltr" data-build-sha>
src/app/[locale]/cars/[id]/page.tsx:365:            <span className="car-year" dir="ltr">
src/app/[locale]/cars/[id]/page.tsx:393:          <p className="car-price" dir="ltr">
src/app/[locale]/cars/[id]/page.tsx:423:              <b dir="ltr">
src/app/[locale]/login/page.tsx:65:              <b dir="ltr">{models.toLocaleString('en-US')}</b>
src/app/[locale]/login/page.tsx:69:              <b dir="ltr">{makes.toLocaleString('en-US')}</b>
src/app/global-error.tsx:19:    <html lang="ar" dir="rtl">
src/app/global-error.tsx:37:          <p lang="en" dir="ltr" style={{ margin: '0 0 20px', lineHeight: 1.7 }}>
public/real-device/index.html:2:<html lang="ar" dir="rtl">
```

### Every `lang=` occurrence, path and line

```
src/components/werks/Mixed.tsx:10: * wrapped in <bdi dir="ltr" lang="en">: isolated from the Arabic around it, and
src/components/werks/Mixed.tsx:23:    <bdi dir="ltr" lang="en">
src/components/SiteFooter.tsx:98:            lang={locale}
src/components/SiteFooter.tsx:108:            lang={other}
src/app/[locale]/layout.tsx:138:    <html lang={locale} dir={dirFor(locale)}>
src/app/[locale]/layout.tsx:207:                  lang={other}
src/app/global-error.tsx:19:    <html lang="ar" dir="rtl">
src/app/global-error.tsx:37:          <p lang="en" dir="ltr" style={{ margin: '0 0 20px', lineHeight: 1.7 }}>
e2e/public.spec.ts:92:    await page.locator('header a.lang[lang="en"]').click();
public/real-device/index.html:2:<html lang="ar" dir="rtl">
```

## Part 2 — axe results

### Before the fix (branch as received, `e5693392`)

| route | HTTP | violations | serious/critical         |
| ----- | ---- | ---------- | ------------------------ |
| `/ar` | 200  | 1          | 1 (`link-name`, 4 nodes) |
| `/en` | 200  | 1          | 1 (`link-name`, 4 nodes) |

The four nodes on each page were the same four catalogue cards' picture links
(`.vehcard-media[href$="mg-cyberster-eg"]`, `.vehcard-media[href$="renault-duster-eg"]`,
`.vehcard:nth-child(3) > .vehcard-media`, `.vehcard:nth-child(4) > .vehcard-media`): an `<a tabindex="-1">`
wrapping an `<img alt="">`, with no other text inside the link.

### After the fix (`d7588d32`), full public route sweep

| route                | HTTP | violations | serious/critical |
| -------------------- | ---- | ---------- | ---------------- |
| `/ar`                | 200  | 0          | 0                |
| `/en`                | 200  | 0          | 0                |
| `/ar/cars`           | 200  | 0          | 0                |
| `/en/cars`           | 200  | 0          | 0                |
| `/ar/studio`         | 200  | 0          | 0                |
| `/en/studio`         | 200  | 0          | 0                |
| `/ar/about`          | 200  | 0          | 0                |
| `/en/about`          | 200  | 0          | 0                |
| `/ar/services`       | 200  | 0          | 0                |
| `/en/services`       | 200  | 0          | 0                |
| `/ar/contact`        | 200  | 0          | 0                |
| `/en/contact`        | 200  | 0          | 0                |
| `/ar/privacy`        | 200  | 0          | 0                |
| `/en/privacy`        | 200  | 0          | 0                |
| `/ar/terms`          | 200  | 0          | 0                |
| `/en/terms`          | 200  | 0          | 0                |
| `/ar/markets`        | 200  | 0          | 0                |
| `/en/markets`        | 200  | 0          | 0                |
| `/ar/workshops`      | 200  | 0          | 0                |
| `/en/workshops`      | 200  | 0          | 0                |
| `/ar/dealers`        | 200  | 0          | 0                |
| `/en/dealers`        | 200  | 0          | 0                |
| `/ar/garage`         | 200  | 0          | 0                |
| `/en/garage`         | 200  | 0          | 0                |
| `/ar/account`        | 200  | 0          | 0                |
| `/en/account`        | 200  | 0          | 0                |
| `/ar/does-not-exist` | 200  | 0          | 0                |
| `/en/does-not-exist` | 200  | 0          | 0                |

28 routes, **0 violations of any impact, 0 serious or critical**. The payload behind that table is
`AXE_JSON_OUT`-shaped and records the measured commit: `{"commit": "d7588d32f1ba96413e3f93561434d9ad60503d59",
"measuredAt": "2026-12-11T20:38:33.297Z", "runOnly": ["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]}`.

## Issues by severity

| id     | impact  | rule                                           | where                                        | state                   |
| ------ | ------- | ---------------------------------------------- | -------------------------------------------- | ----------------------- |
| A11Y-1 | serious | `link-name` — links must have discernible text | `/ar` and `/en` home, 4 catalogue cards each | **fixed** in `f1c2a23d` |

No other serious or critical issue was reported on any of the 28 routes. No `critical` issue was found at all.

**What A11Y-1 was.** `lib/car-photos.ts` sets `alt: ''` on purpose and documents that the caller passes the
localised description. `FeaturedVehicles.tsx` passed `alt={v.photo?.alt ?? v.name}`, and `??` keeps an empty string,
so the fallback never ran: every catalogue photograph on the home page shipped with `alt=""` and its wrapping link
had no accessible name. The fix is `||` instead of `??`, which restores the documented fallback to the car's name.
It is an attribute-level change; no layout, colour, image or copy changed.

## Found but not fixed

**`apps/web/src/app/global-error.tsx` hardcodes `<html lang="ar" dir="rtl">`.** The global error boundary renders
outside the locale layout, so it cannot read the requested locale, and it ships an Arabic document to an English
visitor (the English paragraph inside is correctly marked `lang="en"`, so the document language and the paragraph
disagree). axe does not flag it — it checks that `lang` is valid, not that it matches the content. Fixing it means
deciding how that boundary learns the locale (URL segment, cookie or `Accept-Language`), which is a product decision
rather than an attribute change, so it is recorded here and left alone.

## What this audit does not prove

- axe runs automated rules only. There was **no manual screen-reader pass** (NVDA or VoiceOver), no keyboard-only
  traversal, no 200% zoom / reflow check, and no visual review of the mirrored RTL layout in this run.
- `/ar/studio` and `/en/studio` were measured **without a model** (`?model=` absent), so the 3D viewer panel and the
  A/B comparison page were not covered. `apps/web/scripts/axe.mjs` supports those through `STUDIO_MODEL_ID` and
  `COMPARE_A`/`COMPARE_B`; this run did not set them.
- **Signed-in surfaces were not audited**: no session was created, so `/ar/admin` and the builds API are outside
  this result.
- `apps/web/public/real-device/index.html` is a static tool page outside the Next routes. It appears in the Part 1
  inventory but the route sweep never loads it.
- This is a production build served on localhost, not a field measurement. It says nothing about Lighthouse scores
  or about the gate that measures them.

## What changed on this branch

| commit     | change                                                                                                                                                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `93fb2f8d` | `feat(web): decide text direction in one place with dirFor` — new `apps/web/src/lib/dir.ts` (`dirFor`, `Locale`, `Direction`); replaces the five inline `locale === 'ar' ? 'rtl' : 'ltr'` expressions in the locale layout, the footer and the home page. No rendered markup changes. |
| `f1c2a23d` | `fix(a11y): give the catalogue card picture link a name` — the A11Y-1 fix.                                                                                                                                                                                                            |
| `d7588d32` | `chore(a11y): add the i18n and accessibility audit script` — `scripts/audit-i18n-a11y.sh`, the script that produced this report.                                                                                                                                                      |

**Path note.** The order names `apps/web/lib/dir.ts`. The app's lib directory is `apps/web/src/lib/`, and only
`src/**` is in `apps/web/tsconfig.json`'s `include` (`@/*` maps to `./src/*`), so a file at `apps/web/lib/` would sit
outside typecheck, lint and the import alias. The helper is at `apps/web/src/lib/dir.ts` for that reason.

## Verification run on this branch

```bash
pnpm --filter @gap/web typecheck      # tsc --noEmit: clean
pnpm exec eslint <changed files>      # clean
pnpm exec prettier --check <changed files>   # clean
pnpm --filter @gap/web build          # next build: succeeded (28 routes prerendered)
bash scripts/audit-i18n-a11y.sh       # 0 serious/critical on /ar and /en
```
