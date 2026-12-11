# Defect register — Stage 04

> **خلاصة عربية:** سجل عيوب المرحلة 04: صف لكل عيب رآه أحد في بناء حقيقي، وأين رُئي وسببه وحالته، وقاعدة أن العيب لا يُغلق قبل رؤية الإصلاح في بناء.

One row per defect that someone saw in a real build, with where it was seen, what caused it and
what its current state is. A defect is not closed here until a build that contains the fix has been
looked at; until then it stays "fixed in code, rendering unverified".

Status values: **open** · **fixed in `<commit>`** · **fixed in `<commit>`, still visible in an older
build** · **fixed in `<commit>`, rendering unverified**.

| id    | area                       | summary                                                                                                                                                                                                                               | seen in                                                                                                                       | status                                                                                                                                                                                                                                                                                          |
| ----- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UI-01 | web, Arabic locale         | Car name and trim line sit on the left edge of an RTL page (detail pages and list cards)                                                                                                                                              | `deploy/static-preview` @ `7a7bec1`, screenshots of 2026-12-04 21:11                                                          | fixed in `9305b13`, **rendering unverified**: one look on `996f78a5` (2026-12-06) showed the name and trim line at the right edge, which is one witness and not the two this register needs (Arabic detail page and Arabic list card), so the row is back to unverified until both are captured |
| UI-02 | web, studio 3D viewer      | The coupe switch to High LOD takes 2.7x the SUV switch at first, and the second coupe switch takes 2.3x the first                                                                                                                     | real-device page (`apps/web/public/real-device`) served as a Drive-hosted HTML file, SM-A155F, run of 2026-12-04 16:08:47 UTC | open — the ratio did not reproduce on `777a192`; `firstFrameMs` is not a stable measure of switch cost; what remains to prove is a repeat on the device (Mali-G57), which this host cannot produce                                                                                              |
| UI-03 | web, studio 3D assets      | The coupe's low LOD is missing bodywork: black bands across the roof, down the rear quarter and over the rear glass that the high LOD does not have                                                                                   | head `777a192`, studio viewer at 1440x900, canvas captures of 2026-12-06 01:02                                                | open — present on main at `996f78a5`, pre-existing and not this branch's; same defect in `suv.low.glb` on main, clean in the two test vehicles on this branch; the file is made by `tools/3d/build-lods.mjs`, its setting not isolated                                                          |
| UI-04 | web, studio 3D measurement | The switch harness measures the wrong interval: it reports the first frame and the next twenty, so a stall that lands after the boundary is recorded as a fast switch                                                                 | head `777a192`, real-device page served locally, run of 2026-12-06 00:31-00:32 EET                                            | open — a defect in the instrument, not in the product; evidence is the third switch in that run, 1052 ms first frame with a 9411 ms worst frame in the next twenty                                                                                                                              |
| UI-05 | web, header at 390         | The Arabic menu title and its four links render in the monospace fallback, not the site's Arabic face, so the words read as clipped at 390                                                                                            | main at `996f78a5`, `/ar` at 390x844, 2026-12-06 09:32 EET; the same on this branch at `e94343f`                              | fixed in `de1a78d`, rendering unverified                                                                                                                                                                                                                                                        |
| UI-06 | web, /ar/studio at 1440    | The نموذج مؤقت badge renders at the page's right margin, outside the yellow notice box, instead of inside it                                                                                                                          | main at `996f78a5`, `/ar/studio` at 1440x900, 2026-12-06 09:54 EET; this branch changes only the badge's text to Arabic       | open — the placement is main's; the wording is this branch's and deliberate                                                                                                                                                                                                                     |
| UI-07 | web, /ar/studio/compare    | The footer sits about two thirds down the page with page background below it                                                                                                                                                          | this branch before `59ee324`                                                                                                  | fixed in `59ee324` — the page renders inside the site container                                                                                                                                                                                                                                 |
| UI-08 | web, Arabic typography     | Arabic is set in one face for display and body: the RTL block points `--w-font-display` and `--w-font-body` both at Noto Kufi Arabic, so Arabic has no weight or size contrast, and `Cairo.woff2` is committed and referenced nowhere | main at `996f78a5`, `apps/web/src/app/globals.css` root and RTL blocks, `apps/web/public/fonts/`                              | open — a font-stack defect and not a copy defect; must not be closed by editing strings; the fix is a real Arabic display face and a real Arabic body face, chosen separately                                                                                                                   |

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
elements the fix introduced, with no `dir` attribute on them. The two 1440x900 captures this
paragraph used to claim (/ar/cars and the 2024 Ford Mustang detail page) are not in the repo:
docs/evidence/screenshots/s04/ holds no capture of /ar/cars and none of a car detail page, and
docs/evidence/werks/cars-ar-desktop-1440.png predates this build. The row stays unverified until
both captures exist.

**What this does not cover.** No capture exists at all for this row; 390 was not re-shot either. And on the detail page the column has no gutter at all (`main` and the `<h1>`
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

**Where it came from: the file, made by one named step.** The defect is in `coupe.low.glb`. That file
was produced by a single step, and both downloaded assets went through it:

- Script: `tools/3d/build-lods.mjs`, introduced in `83e3d3a` on 2026-12-03. The blob on main at
  `996f78a5` is byte-identical to the one in that commit (`2994db1`), so this is the script that made
  the shipped low files and it is on main unchanged.
- Command: `node tools/3d/build-lods.mjs <source> apps/web/public/models <name>`.
- Tool: gltf-transform 4.5.1, with meshoptimizer and sharp.
- Transform order, as written in the file: dedup, flatten, join, weld, center, simplify
  (MeshoptSimplifier, ratio 0.35 with error 0.01 at LOD1, ratio 0.08 with error 0.05 at LOD2),
  resample, prune, textureCompress (sharp, WebP, 1024 px at LOD1 and 512 px at LOD2, quality 80),
  then meshopt QUANTIZE.
- Coupe: the Sketchfab "Generic Coupe Azura" GLB straight into that script. SUV:
  `tools/3d/extract-suv.mjs` first, then the same script; the licence record's own words are "then the
  same pipeline as the coupe".
- Documented in `docs/3d-spike.md` under "Pipeline" (both scripts and the re-run command) and in
  `docs/licenses/3d-models.json` (the `changes` field of the coupe record and of the suv record).
- The two script-generated vehicles never go through it: `tools/3d/build-test-vehicles.mjs` contains no
  simplify call, builds its three levels as parametric geometry and runs only dedup, prune and meshopt.

**Two statements, and they stay separate.**

1. The mechanism is identified for the script. Run over `test_sport_001.high.glb`, `tools/3d/build-lods.mjs`
   drops the `details` mesh and merges the four separate wheel anchors into a single node. Its own log
   says "Removed types... Node (1), TextureInfo (5), Material (1)", and the LOD2 it writes has no
   `details` node and one `wheel_anchor_fl` node whose extent is 5.9 × 2 × 10.5 against 0.7 × 2 × 2 for
   each of the four anchors in the high file. It is a destructive transform and not a decimator.
2. The cause is not identified for the two shipped files. Their input was the raw Sketchfab GLB, which is
   git-ignored under `source-models/` and no longer exists, so the setting that flattened
   `Details_Azura_Chrome_0` and `Details_Azura_Glass_0` cannot be confirmed by re-run. A re-run of that
   script on the shipped `coupe.high.glb` (decompressed first, because the script registers only the
   meshopt encoder and cannot read a meshopt-compressed input) does not reproduce the collapse:
   `Details_Azura_Chrome_0` measures 131.7 × 280.6 × 71.3 in that LOD2 against 78.2 × 59.6 × 71.4 in
   the shipped file, 5,476 triangles against 5,450.

Reproducing it is closed: nobody re-runs the step to chase it, and the third-party asset is not pulled
back into the repository to argue it.

**Standing instruction: never run `tools/3d/build-lods.mjs` over the two test vehicles.** The step is
destructive to them, as statement 1 shows: it removes a named mesh and collapses four named anchors into
one, which breaks the per-corner fitment proof the two vehicles exist to carry. They are written complete
by `tools/3d/build-test-vehicles.mjs`, and nothing else writes them.

**Decision: the two broken low files are re-derived, not shipped known-defective.** The route keeps mesh
identity. `join` and `prune` come out of the step, because those are the transforms that remove a named
mesh and collapse the four separate anchors into one node. That alone is not enough to be honest about
this pair: in the shipped coupe no node is lost at either level (17 nodes, same names), so the failure
there is extent collapsing inside `simplify`, and a route that only removes `join` and `prune` would
still ship it. So `simplify` also has to be constrained per mesh, or the two `Details` meshes held out of
it, and every level checked against the high level's per-mesh extents before it is written. Re-deriving
also needs the source asset, which is not in the repository.

**On main.** `coupe.low.glb` is on main at `996f78a5`, so UI-03 is a pre-existing defect that this branch
inherits, not one it introduces. Anyone reading this row should read that first: the broken asset has
been live on main, and the branch under review did not create it.

**Scope, measured on the three other vehicles.** The suv is on main at `996f78a5`; the two test vehicles
exist only on this branch at `777a192` and are not on main. Each was captured the same way as the coupe:
1440x900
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

**Who owns it.** `tools/3d/build-lods.mjs`, the LOD step that produced `coupe.low.glb`, and not the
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

## UI-05 — the Arabic menu items rendered in a Latin monospace fallback

**Seen.** main at `996f78a5`, `/ar`, viewport 390x844, DPR 1, full-viewport capture:
`docs/evidence/screenshots/s04/main-996f78a5-390x844.png`. The header shows a bordered box between the
language switch and the brand whose text reads القا then a gap then ئمة.

**Measured, and corrected.** The first reading of this entry called that "clipped mid-word" and said the
word "does not fit". Re-measured on main at `6be24d35` in headless Chromium (Playwright 1.65.2, DPR 1 and
DPR 2) at 320, 360, 375, 390, 414, 480, 540, 600, 700 and 760 px, on `/ar` and `/en`: no pixel is cut.
The control is 68.36 px wide with a 46.36 px content box, the label's advance is 46.36 px, it is one line,
and its ink sits inside the content box (x 138.0-179.5 inside 136.5-182.9, y 25.5-34.0 inside 19.7-39.4).
The box is shrink-to-fit, so the label always fills its content box exactly; that, not an overflow, is
why it read as "does not fit". The DPR-1 capture is pixel-identical to the reference above (the same ink
columns), so this is the same rendering the original entry photographed, not a different font
environment.

**Cause.** `--w-font-mono` is `'IBM Plex Mono', ui-monospace, monospace`. IBM Plex Mono carries no Arabic
glyphs, so the browser drew the menu's Arabic items with the platform's generic monospace fallback: 46.36 px
for القائمة against 34.00 px in `'Noto Kufi Arabic'`, the face the rest of the Arabic page uses, and the
same for the four links inside the panel (65.03 px against 46.00 for الكاتالوج, 57.80 against 51.00 for
الاستوديو, 57.80 against 47.00 for التعديلات, 43.36 against 29.00 for الجراج). In that fallback the ink
splits into clusters with gaps of 4-5.5 px, which is what reads as a clipped word; the panel rows are
already full width, so the links overflowed nothing and were still hard to read. The `.mmenu summary` and
`.mmenu-panel a` rules also carry the Latin chrome's `letter-spacing` (0.14em) and
`text-transform: uppercase`, and the `[dir='rtl']` reset list that neutralises both for `.brand`,
`.links`, `.lang` and the headings did not include either selector. Measured, that tracking has no effect
on this Arabic run's advance (46.36 px at `0` and at `1.54px`, in a span and through canvas
`measureText`), so removing it is a correctness fix and not the width cause.

**Attribution.** `f1452f1` ("feat(web): mobile menu below 760px, and a language switch whose name matches
its label", 2026-12-04 22:01 +02) adds both the `details.mmenu` markup and the `.mmenu` CSS rules,
including the mono stack and the tracking; its parent carries neither, and no later commit touches the
`.mmenu` rules.

**Fix.** In `apps/web/src/app/globals.css`, scoped to the menu only: `.mmenu summary` and
`.mmenu-panel a` join the existing `[dir='rtl']` reset list (letter-spacing 0, text-transform none), and
one `[dir='rtl'] .mmenu summary, [dir='rtl'] .mmenu-panel a` rule sets `font-family: var(--w-font-body)`,
which is `'Noto Kufi Arabic'` first under RTL and is already loaded by the page. No global font token is
changed, no new font is loaded, no other element is touched, and there is no `overflow: hidden`, no `clip`
and no widened box. Shots in `docs/evidence/screenshots/s04/`, all DPR 2: the 390x844 pairs
`ui05-ar-title-*`, `ui05-ar-menu-open-*`, `ui05-ar-links-*`, `ui05-en-title-*` and `ui05-en-menu-open-*`
each `-before` and `-after`, and `ui05-{ar,en}-menu-{closed,open}-{320,360,414,760}x844-dpr2.png` for the
rest of the range.

**State.** fixed in `de1a78d`, rendering unverified. That is the commit that carries the CSS change; the
commit after it adds only these shots and this entry, so it cannot name itself. Arabic: title advance
34.00 px in a 56.00 px box, the four links at 46.00 / 51.00 / 47.00 / 29.00 px in full-width rows, ink
gaps down to 1.5-2.0 px, no horizontal scroll at 320, 360, 390, 414 or 760 px, brand and language switch
still visible. English: unchanged at 34.17 px in 56.17 px with `letter-spacing: 1.54px` and
`text-transform: uppercase`, links unchanged at 60.77 / 52.09 / 112.84 / 52.09 px. UI-08 (the Arabic face
of the rest of the chrome) is untouched.

## UI-06 — the placeholder badge sits outside the notice box

**Seen.** Measured on main at `996f78a5`, `/ar/studio` at 1440x900, DPR 1, headless Chromium. The notice
box is the yellow inline span at x 758-1226. The badge is a `<strong>` at x 1231-1332, y 249-276: to the
right of the box and on the page background, its right edge level with the right edge of the page
container. So it renders outside the box at the page's right margin; it is not at the box's left edge.
Crop: `docs/evidence/screenshots/s04/badge-main-996f78a5-1440.png` (1250x70, taken at DPR 1, the notice
line only).

**Attribution.** The placement is main's. This branch changes only the badge's text to Arabic: its two
commits change `apps/web/messages/ar.json` and add screenshots and the six-shots note, and nothing in
them touches the studio layout or the stylesheet, so the position here is unchanged by this branch.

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

## UI-08 — Arabic is one face at every size and weight

**Measured on main at `996f78a5`, `apps/web/src/app/globals.css`.** The root sets
`--w-font-display: 'Barlow Condensed', 'Noto Kufi Arabic', sans-serif` and
`--w-font-body: 'Inter', 'Noto Kufi Arabic', system-ui, sans-serif`. The RTL block then points both at the
same Arabic face:

```
[dir='rtl'] {
  --w-font-display: 'Noto Kufi Arabic', 'Barlow Condensed', sans-serif;
  --w-font-body: 'Noto Kufi Arabic', 'Inter', system-ui, sans-serif;
}
```

One `@font-face` (weight 400-700) serves every Arabic heading, body line, label and button. Arabic has
one face, no display face separate from the body face, and no second weight family to give contrast. In
RTL the same stack also resolves Latin text on an Arabic page to Noto Kufi Arabic before Inter: the
`PLACEHOLDER` badge measured on `/ar/studio` computes
`font-family: "Noto Kufi Arabic", Inter, system-ui, sans-serif` at weight 700, 14 px.

**A font that is committed and never loaded.** `apps/web/public/fonts/Cairo.woff2` (104 KB, OFL 1.1,
licence record `docs/licenses/fonts.json`) is in the repository with no `@font-face` for it and no
reference from any stylesheet or component: `git grep Cairo 996f78a5 -- apps/web/src apps/web/messages`
returns nothing. The one Arabic face in the repo that is not Noto Kufi is never loaded.

**Why it matters.** One Arabic face at every size and weight is the mechanism named for a standalone
hamza that flattens on an alef at small size. `studio.compare.none` is only the first string anyone
looked at, and its text is right: the string carries U+0621, read codepoint by codepoint at `e94343f`.
This row must not be closed by editing strings.

**Where to read it.** On this branch `globals.css` is an older revision (this branch is 98 commits behind
main) that still declares Cairo and has no Noto Kufi at all, so the RTL block quoted above is not in the
file here. Read it on main at `996f78a5`.

**State.** open. The fix is a real Arabic display face and a real Arabic body face, chosen separately,
with the RTL block pointing at each.

## Process deviation — the two test vehicles were not made in Blender

Written down so nobody rediscovers it in three months. The owner's directive for the Stage 02 studio
required the placeholder vehicles to be built in Blender. They were not. `tools/3d/build-test-vehicles.mjs`
generates both as parametric geometry in Node with gltf-transform and writes their three levels itself,
and it is the only source of either file. The record is commit `504cc48` ("feat(3d): two original
procedural placeholder vehicles with four per-corner wheel anchors") and the two entries in
`docs/licenses/3d-models.json`: `test-sport-001` and `test-suv-001`, both "self-made", author "Rook
(project script)", changes "Generated from scratch by script; no source asset".

It is a process deviation and not a licence exposure: original geometry, no external asset, no
manufacturer mark by construction, and the licence record already carries "spike only, NOT approved for
production use". It is not a blocker for #61 and it is being put to the owner separately, not through
this register.
