# Defect register — Stage 04

One row per defect that someone saw in a real build, with where it was seen, what caused it and
what its current state is. A defect is not closed here until a build that contains the fix has been
looked at; until then it stays "fixed in code, rendering unverified".

Status values: **open** · **fixed in `<commit>`** · **fixed in `<commit>`, still visible in an older
build** · **fixed in `<commit>`, rendering unverified**.

| id    | area               | summary                                                                                  | seen in                                                              | status                                                                                              |
| ----- | ------------------ | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| UI-01 | web, Arabic locale | Car name and trim line sit on the left edge of an RTL page (detail pages and list cards) | `deploy/static-preview` @ `7a7bec1`, screenshots of 2026-12-04 21:11 | fixed in `9305b13`, still visible in the old preview build; rendering of the fixed build unverified |

## UI-01 — Latin car headings left-aligned in the Arabic pages

**Seen.** `apps/web/out` built from `7a7bec1` (`deploy/static-preview`), served locally and captured
with headless Chromium at 1440x900, locale `ar-EG`. The detail page for the 2022 Toyota GR86 showed
the `<h1>` "2022 Toyota GR86" and the line "GR86 · US" starting at the left edge of the content
column, while every Arabic element on the page sits on the right.

**Measured, not eyeballed.** Computed style and boxes on every Arabic page of that build:

```
/ar/cars/17846b8c-.../  h1 align=start dir=ltr x=204 right=1236 w=1032 :: 2022 Toyota GR86
/ar/cars/17846b8c-.../  p  align=start dir=ltr x=204 right=1236 w=1032 :: GR86 · US
/ar/cars/f5abdbd2-.../  h1 align=start dir=ltr :: 2023 Honda Civic Type R
/ar/cars/f28030f0-.../  h1 align=start dir=ltr :: 2024 Honda CR-V
/ar/cars/887e11a0-.../  h1 align=start dir=ltr :: 2024 Mazda MX-5 Miata
/ar/cars/0d88bb48-.../  h1 align=start dir=ltr :: 2024 Ford Mustang
/ar/cars/               h2 align=start dir=ltr x=920 right=1219 w=299 :: 2024 Ford Mustang
/ar/cars/               p  align=start dir=ltr x=920 right=1219 w=299 :: GT
```

**Cause.** The car name and trim line were wrapped in `dir="ltr"`. That flips the whole block to
left-to-right inside the RTL page, so the Latin text hugs the left edge instead of the right.

**Scope in that build.** All five Arabic detail pages (title and trim/market line) and the Arabic
cars-list cards (name and trim). Not affected: the Arabic home page, the Arabic studio page (its
Latin stats line is meant to be LTR), and the English pages.

**Fix.** `9305b13` — "fix(web): right-align Latin car headings in the Arabic locale and correct the
stage badge" (2026-12-04 14:29 +02, merged in PR #21). It changes
`apps/web/src/app/[locale]/cars/[id]/page.tsx` and `apps/web/src/components/CarsBrowser.tsx`,
replacing the `dir="ltr"` wrappers with `<bdi>`, so the block keeps the page's RTL alignment while
the Latin run still renders left-to-right internally.

**Why the preview still shows it.** `deploy/static-preview` was branched from `fix/stage-02-1` and
never took `9305b13`:

```
git merge-base --is-ancestor 9305b13 7a7bec1   -> no
git merge-base --is-ancestor 9305b13 9d273b8   -> yes
```

**Still to prove.** The fixed rendering itself has not been looked at. Producing a static export
needs the API and Postgres running at build time, so it is not a screenshot that can be taken on
demand; the next build from a branch that contains `9305b13` closes this row.

## Earlier dataset defects

D1–D10 were reported in the reviewer's Stage 04 order and closed on the data branch, where the
evidence lives: `data/DEDUPE-LOG.md` for the merges and inherited values, `data/ROW-COUNTS.md` and
`data/ROW-COUNT-STAGES.json` for the per-model row counts. They are tracked there rather than
duplicated here.
