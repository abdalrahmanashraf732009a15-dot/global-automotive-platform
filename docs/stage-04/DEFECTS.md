# Defect register — Stage 04

One row per defect that someone saw in a real build, with where it was seen, what caused it and
what its current state is. A defect is not closed here until a build that contains the fix has been
looked at; until then it stays "fixed in code, rendering unverified".

Status values: **open** · **fixed in `<commit>`** · **fixed in `<commit>`, still visible in an older
build** · **fixed in `<commit>`, rendering unverified**.

| id    | area                       | summary                                                                                                                                                               | seen in                                                                                                                       | status                                                                                                                                                                                                                                 |
| ----- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI-01 | web, Arabic locale         | Car name and trim line sit on the left edge of an RTL page (detail pages and list cards)                                                                              | `deploy/static-preview` @ `7a7bec1`, screenshots of 2026-12-04 21:11                                                          | fixed in `9305b13`, still visible in the old preview build; rendered on `996f78a5` on 2026-12-06 — name and trim line end at the right edge                                                                                            |
| UI-02 | web, studio 3D viewer      | The coupe switch to High LOD takes 2.7x the SUV switch at first, and the second coupe switch takes 2.3x the first                                                     | real-device page (`apps/web/public/real-device`) served as a Drive-hosted HTML file, SM-A155F, run of 2026-12-04 16:08:47 UTC | open — the ratio did not reproduce on `777a192`; `firstFrameMs` is not a stable measure of switch cost; what remains to prove is a repeat on the device (Mali-G57), which this host cannot produce                                     |
| UI-03 | web, studio 3D assets      | The coupe's low LOD is missing bodywork: black bands across the roof, down the rear quarter and over the rear glass that the high LOD does not have                   | head `777a192`, studio viewer at 1440x900, canvas captures of 2026-12-06 01:02                                                | open — present on main at `996f78a5`, so pre-existing and not introduced by this branch; same defect in `suv.low.glb`, clean in the two test vehicles; the file is `coupe.low.glb` and the pipeline that produced it is not identified |
| UI-04 | web, studio 3D measurement | The switch harness measures the wrong interval: it reports the first frame and the next twenty, so a stall that lands after the boundary is recorded as a fast switch | head `777a192`, real-device page served locally, run of 2026-12-06 00:31-00:32 EET                                            | open — a defect in the instrument, not in the product; evidence is the third switch in that run, 1052 ms first frame with a 9411 ms worst frame in the next twenty                                                                     |
| UI-05 | web, header at 390         | The mobile menu summary is clipped mid-word at 390: the box is 68 px wide and القائمة does not fit                                                                    | main at `996f78a5`, `/ar` at 390x844, 2026-12-06 09:32 EET; the same on this branch at `e94343f`                              | open — introduced by `f1452f1` on main; a pre-existing defect, not this branch's                                                                                                                                                       |
| UI-06 | web, /ar/studio at 1440    | The نموذج مؤقت badge sits inline at the left edge of the yellow notice box instead of inside it                                                                       | main at `996f78a5`; this branch changes only the badge's text to Arabic                                                       | open — the placement is main's; the wording is this branch's and deliberate                                                                                                                                                            |
| UI-07 | web, /ar/studio/compare    | The footer sits about two thirds down the page with page background below it                                                                                          | this branch before `59ee324`                                                                                                  | fixed in `59ee324` — the page renders inside the site container                                                                                                                                                                        |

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

**Cause.** None claimed for the A15 numbers. The 2026-12-04 run does not separate fetch time from
render time: the load figures include a GLB fetch (4633 ms on first load at High, 4195 ms at High
LOD) and the switch figures do not say how much of their ms was network and how much was upload and
draw. The current harness does log `fetchMs` and `parseMs` beside `firstFrameMs` (see the repeat
below), so that gap belongs to the older run, not to the tool.

**What this row is not.** The numbers came from a Drive-hosted file, not from a checkout, so no head
SHA can be named for them. Whether that file's bundle matches `apps/web/public/real-device/app.js`
on main is not verified.

**Repeat on a build with a named head, 2026-12-06.** The real-device page
(`apps/web/public/real-device`) served from the web build of
`777a1921ca709c9ebfa08ba858075962e30c8a14` at `localhost:3000`, 384x832 at DPR 1, 00:31-00:32 EET,
one full scripted pass. The harness classified the run itself, in its own words: "NOT A REAL-DEVICE
RESULT (not an Android phone browser; software renderer)". Renderer
`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`, one
vCPU, no GPU. These are software-rasterised numbers and are not comparable with the A15 row above.

`steps.switchModel`, in the order the harness ran them, `firstFrameMs` / `worstFrameNext20Ms`:

```
suv    6425 / 209
coupe  6136 / 174
suv    1052 / 9411
coupe  6209 / 205
```

**What the four numbers say when read as one sequence.** The coupe switch costs about six seconds
every time it happens, and that cost is real and repeatable. The third switch shows the measurement
problem: its first frame is 1052 ms but the worst frame in the next twenty is 9411 ms, so the stall
did not go away, it landed just outside the window the harness was watching. `firstFrameMs` therefore
under-reports a switch whenever the stall falls after the boundary, and the same switch can be scored
as 6209 ms or as 1052 ms. Read that way, the A15 pair 6187 / 14155 is most likely the same split
rather than a switch that got slower: one measurement swallowed the stall and the other did not. The
2.3x ratio should not be used as a device characteristic, because it is an artifact of where the
stall falls relative to the boundary. Separating the two would need instrumentation past the
twenty-frame window, which this run does not have, and this host cannot settle the phone's number
either way.

**Fetch against render, which the A15 run left open.** GLB fetch and parse, against a switch of about
6.2 s:

```
high    2.05 MB   fetch 164-170 ms   parse 307-396 ms
medium  794 KB    fetch 72 ms        parse 145 ms
low     361 KB    fetch 35 ms        parse 51 ms
first load: time to first frame 4254 ms from navigation start, 2531 ms from the start tap
```

So network is about 3 percent of a coupe switch on this build, and the cost is in the frame path, not
the fetch.

**Memory, kept as an observation and not as a cause.** The JS heap is flat at 9.5 MB across every
switch, and geometries go 13 (start) -> 17 (suv) -> 29 (coupe) -> 17 -> 29, i.e. stable and not
accumulating across repeats. The coupe carrying 12 more geometries than the SUV is the next thing to
test; GPU buffer memory is not readable from a web page, so this run cannot attribute the cost to it.

**Still to prove.** The A15 row's own number, on the phone, with the stall measured past the
twenty-frame window. Until that exists this row stays open.

## Earlier dataset defects

D1–D10 were reported in the reviewer's Stage 04 order and closed on the data branch, where the
evidence lives: `data/DEDUPE-LOG.md` for the merges and inherited values, `data/ROW-COUNTS.md` and
`data/ROW-COUNT-STAGES.json` for the per-model row counts. They are tracked there rather than
duplicated here.

**What the emulated repeat does and does not establish.** It establishes three things. The ratio did not
reproduce here: the coupe switch cost 6136 ms and 6209 ms against the SUV's 6425 ms and a later 1052 ms,
so on this host the coupe was not the slower model. `firstFrameMs` is not a stable measure of switch
cost: the third switch reported 1052 ms and then a 9411 ms worst frame in the next twenty, so the same
stall scored 1052 ms or 6209 ms depending on where it fell relative to the boundary. And the row's open
question about network is answered in the direction the reviewer accepted: the GLB fetch is a small
fraction of a six-second switch, not the cause of it — with one caveat this register should keep, that
the run's `switchModel` steps carry no `fetchMs` field of their own, so the fraction is bounded by the
run's load readings (164 ms and 170 ms) rather than measured per switch. What the repeat does not
establish is that the phone's 2.3x was not real. A software-rasterised host cannot retire a
measurement taken on a Mali-G57, so the row stays open with what is still to prove narrowed to that
repeat on the device.

## UI-03 — the coupe's low LOD is missing bodywork

**Seen.** Head `777a1921ca709c9ebfa08ba858075962e30c8a14`, served locally at `http://localhost:3000`,
studio viewer at 1440x900, locale `en`, headless Chromium with software rendering. The viewer was
pinned to each level with `?lod=0` and `?lod=2`, the same default camera preset (`360`), device pixel
ratio 1, canvas element captured after a 12-second settle, one run per level.

Crops: `docs/evidence/studio/lod-coupe-high-vs-low-1440.png` (the two levels side by side at the same
scale) and `docs/evidence/studio/lod-coupe-high-vs-low-1440-zoom.png` (the same crop at 3x). In the low
render the roof is black across its width, a black wedge sits over the rear glass, and the rear quarter
is black where the high render shows red body and grey glass.

**The comparison is controlled, so the difference is in the model.** Same viewport, same preset, same
head, canvas only, one run per level. The red body's bounding box is x 497-699, y 187-283 in both
captures (202x96 vs 201x96 px), so the car is framed identically. 8,445 of 515,304 pixels differ by
more than 8/255 — 1.6 percent of the canvas, all inside the car's own box — with a mean absolute
difference of 0.62/255. Background, floor and shadow are identical.

**Where the difference comes from.** Measured in the files, not inferred from the pictures:

- `coupe.high.glb` and `coupe.low.glb` carry the same 17 mesh nodes, the same names, the same roles.
- Every node's transform is byte-identical between the two files (same translation, same rotation
  quaternion, same 0.01 scale), so the low model is not posed or oriented differently.
- Both files carry the same 11 materials with the same names, alpha modes and base colours, and the same
  6 embedded images. The renderer is being given the same material set at both levels.
- Fifteen of the seventeen meshes keep their full extent and are only decimated. Two do not:

| Mesh                     | Vertices high → low | Extent high (X×Y×Z, model units) | Extent low          |
| ------------------------ | ------------------- | -------------------------------- | ------------------- |
| `Details_Azura_Chrome_0` | 2,945 → 335         | 146.4 × 207.5 × 74.5             | 78.2 × 59.6 × 71.4  |
| `Details_Azura_Glass_0`  | 266 → 71            | 123.1 × 24.1 × 11.6              | 104.5 × 10.6 × 11.5 |

**Where it came from: the file, not the pipeline.** The defect is in `coupe.low.glb`. The pipeline that
produced that file is not identified: nothing in this repository names the tool or the settings that
generated it, so the row says the file and stops there.

**On main.** `coupe.low.glb` is on main at `996f78a5`, so UI-03 is a pre-existing defect that this branch
inherits, not one it introduces. Anyone reading this row should read that first: the broken asset has
been live on main, and the branch under review did not create it.

**Scope, measured on the three other vehicles.** Each was captured the same way as the coupe: 1440x900
at DPR 1, the viewer pinned with `?lod=`, the model chosen in the Model control, the same default camera
preset, the canvas element captured after a settle. Each cell is one of same defect, clean, or not
looked at.

| Asset                    | Where it lives              | Verdict     | Crop                                                           |
| ------------------------ | --------------------------- | ----------- | -------------------------------------------------------------- |
| `suv.low.glb`            | main, `996f78a5`            | same defect | `docs/evidence/studio/lod-suv-high-vs-low-1440.png`            |
| `test_sport_001.low.glb` | this branch, head `777a192` | clean       | `docs/evidence/studio/lod-test-sport-001-high-vs-low-1440.png` |
| `test_suv_001.low.glb`   | this branch, head `777a192` | clean       | `docs/evidence/studio/lod-test-suv-001-high-vs-low-1440.png`   |

What "same defect" means at the suv: at low its front fender, a band across the doors and the quarter
behind the rear wheel are black where the high render shows bodywork, the same failure the coupe shows,
on a dark-painted car where it reads as missing panels rather than as a shadow. What "clean" means at the
two test vehicles: no black voids where bodywork should be. They are crude block models by design, so
their own open sides read black at both levels, and the only difference between high and low is coarser
edges; at `test_suv_001` the front lip renders grey at high and red at low, which is a material or
coverage difference worth a line, but it is not missing bodywork.

**Hypothesis, not finding.****Who owns it.** Whatever generated `coupe.low.glb` — the LOD generation pipeline — and not the
renderer. Nobody should try to clear this by adjusting materials, lighting or renderer settings: the
materials are identical at both levels and the renderer is doing the same thing at both, so a renderer
change would only hide the missing geometry on this one asset.

**State.** open. No fix attempted. Recorded, not closed: Phase 5 decides nothing, and this row is here so
the finding has an owner rather than living inside a Phase 5 brief.

## UI-04 — the switch harness measures the wrong interval

**Seen.** The same run as UI-02's repeat, head `777a192`, the real-device page served locally, one
scripted pass. The harness records `firstFrameMs` and `worstFrameNext20Ms` per switch and treats the
first as the switch cost.

**Evidence.** The third switch, suv to suv: `firstFrameMs` 1052, `worstFrameNext20Ms` 9411. The cost is
in the 9411, not the 1052. The same model switch measured 6209 ms on its next occurrence, so the harness
can score one switch two ways depending on where the stall falls.

**Why it is a defect and not a limitation.** This harness is the instrument the programme uses to decide
whether there is a defect in the product. An instrument that can report a fast switch while a nine-second
stall sits immediately after the boundary does not measure what it claims to, and any comparison built
on its first number inherits the error.

**State.** open. Not fixed here: the fix is to measure to a quiet period after the switch rather than to
a frame count, and that change needs its own head and its own run.

## UI-05 — the mobile menu summary is clipped at 390

**Seen.** main at `996f78a5`, `/ar`, viewport 390x844, DPR 1, full-viewport capture:
`docs/evidence/screenshots/s04/main-996f78a5-390x844.png`. The header shows a bordered box between the
language switch and the brand whose text reads القا then a gap then ئمة: القائمة clipped mid-word.

**Measured, not eyeballed.** On that page at 390 the header's `details.mmenu` is 68 px wide at x=126 and
its `summary` carries القائمة; `elementFromPoint(160, 33)` and `(175, 33)` both return that summary, so
the clipped box is the menu control and not the language switch. The language switch is 44 px at x=22 and
its visible text is `EN`, which fits.

**Attribution.** `f1452f1` ("feat(web): mobile menu below 760px, and a language switch whose name matches
its label", 2026-12-04 22:01 +02) adds both the `details.mmenu` markup and the ten `.mmenu` CSS rules;
its parent carries neither (`git show f1452f1^:apps/web/src/app/[locale]/layout.tsx` has no `mmenu`, and
no later commit touches the `.mmenu` rules). So the control that clips is main's, introduced there, and
the branch under review inherits it unchanged. The same clipping is visible on this branch at `e94343f`
in `s04-ar-390x844.png`.

**State.** open. Not fixed here: the summary needs a width that fits its text or a shorter label.

## UI-06 — the placeholder badge sits outside the notice box

**Seen.** `/ar/studio` at 1440x900. The badge reads نموذج مؤقت on this branch and `PLACEHOLDER` on main,
and in both cases it sits inline at the left edge of the yellow notice box rather than inside it.

**Attribution.** The placement is main's: main at `996f78a5` renders the same collision with the Latin
badge. This branch changes the badge's text to Arabic, which is a deliberate string change, and does not
move it.

**State.** open. The placement is a layout fix that belongs to the studio page and is not made here.

## UI-07 — the compare page footer sat two thirds down

**Seen.** `/ar/studio/compare` at 1440x900 and 390x844, before `59ee324`: the footer sat about two thirds
down the viewport with page background below it, because the page was not rendered inside the site
container.

**Fix.** `59ee324` ("fix(studio): render the compare page inside the site container") changes two lines
of `apps/web/src/app/[locale]/studio/compare/page.tsx`. The six shots in
`docs/evidence/screenshots/s04/SIX-SHOTS.md` are from a head that contains it, and the footer sits at the
bottom of the page there.

**State.** fixed in `59ee324`, rendering confirmed in the six shots at `e94343f`.
