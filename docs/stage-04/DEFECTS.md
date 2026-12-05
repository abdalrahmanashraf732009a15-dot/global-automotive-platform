# Defect register — Stage 04

One row per defect that someone saw in a real build, with where it was seen, what caused it and
what its current state is. A defect is not closed here until a build that contains the fix has been
looked at; until then it stays "fixed in code, rendering unverified".

Status values: **open** · **fixed in `<commit>`** · **fixed in `<commit>`, still visible in an older
build** · **fixed in `<commit>`, rendering unverified**.

| id    | area                  | summary                                                                                                           | seen in                                                                                                                       | status                                                                                                                                      |
| ----- | --------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| UI-01 | web, Arabic locale    | Car name and trim line sit on the left edge of an RTL page (detail pages and list cards)                          | `deploy/static-preview` @ `7a7bec1`, screenshots of 2026-12-04 21:11                                                          | fixed in `9305b13`, still visible in the old preview build; rendered on `996f78a5` on 2026-12-06 — name and trim line end at the right edge |
| UI-02 | web, studio 3D viewer | The coupe switch to High LOD takes 2.7x the SUV switch at first, and the second coupe switch takes 2.3x the first | real-device page (`apps/web/public/real-device`) served as a Drive-hosted HTML file, SM-A155F, run of 2026-12-04 16:08:47 UTC | open — no cause claimed; needs a repeat on a real build with a named head                                                                   |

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

**Rendered on the fixed build, 2026-12-06.** Looked at `main` at
`996f78a5c67253662ff5bd51d0c94075475ca195`, which contains `9305b13`
(`git merge-base --is-ancestor 9305b13 996f78a5` exits 0). Built from a checkout of that commit
(`git status` clean), served locally against the local API on 2026-12-06 at 00:16 EET, and captured
with headless Chromium at 1440x900, locale `ar-EG`. Boxes come from `Range.getBoundingClientRect()`
on the text itself, not from the element's box and not by eye:

```
/ar/cars/f1ee9d85-.../  <bdi> "2024 Ford Mustang"   dir=(none)  align=start  text x=1171 right=1440
/ar/cars/f1ee9d85-.../  <bdi> "GT"                 dir=(none)  align=start  text x=1422 right=1440
/ar/cars/f1ee9d85-.../  <bdi> "EU"                 dir=(none)  align=start  text x=1390 right=1408
/ar/cars/               card <bdi> "2024 Ford Mustang"  dir=(none)  align=start  text right=1315
```

The name and the trim/market line now end at the right edge of their column, in the `<bdi>`
elements the fix introduced, with no `dir` attribute on them. Two screenshots at 1440x900 were taken
of that build, `/ar/cars` and the 2024 Ford Mustang detail page.

**What this does not cover.** The 1440x900 captures are the only rendering checked; 390 was not
re-shot for this row. And on the detail page the column has no gutter at all (`main` and the `<h1>`
both compute `padding: 0` and span the full 1440), so "right edge" there is the viewport edge. That
is a layout observation about the detail page, separate from this defect, and it is not fixed here.

## UI-02 — the coupe switch is slow, and slower the second time

**Seen.** The real-device page (`apps/web/public/real-device`), served as a Drive-hosted HTML file
and run on the owner's SM-A155F (Android 16, Chrome 158, Mali-G57 MC2), 2026-12-04 16:08:47 UTC. Not
`/studio/measure`, and not a build from a checkout.

**Measured, as the JSON reported it.** First frame after a switch, then the worst frame of the next
20, in ms:

```
coupe:   6187 | 17,   then 14155 | 18
suv:     2284 | 19,   and  2401 | 18
wheels:  619 / 720 / 20 / 369 / 20 (worst-next-20 18 to 28)
paints:  20 / 19 / 21 / 19 / 22 / 19   (worst-next-20 18)
```

So the first coupe switch is 6187 ms against the SUV's 2284 ms, 2.7 times as long, and the second
coupe switch is 14155 ms against the first's 6187 ms, 2.3 times as long again. The frames after
each switch are normal, 17 to 19 ms. The JS heap is flat at 9.5 MB across the run, so this is not
memory growth.

**Cause.** None claimed. The run does not separate fetch time from render time: the load figures
include a GLB fetch (4633 ms on first load at High, 4195 ms at High LOD) and the switch
figures do not say how much of their ms was network and how much was upload and draw.

**What this row is not.** The numbers came from a Drive-hosted file, not from a checkout, so no head
SHA can be named for them. Whether that file's bundle matches `apps/web/public/real-device/app.js`
on main is not verified.

**Still to prove.** A repeat on a real build with a named head, with fetch time logged separately
from render time, on the coupe switch twice in a row. Until that exists the row stays open.

## Earlier dataset defects

D1–D10 were reported in the reviewer's Stage 04 order and closed on the data branch, where the
evidence lives: `data/DEDUPE-LOG.md` for the merges and inherited values, `data/ROW-COUNTS.md` and
`data/ROW-COUNT-STAGES.json` for the per-model row counts. They are tracked there rather than
duplicated here.
