# Evidence index

One row per head. A row counts only for the exact commit in its SHA column: a CI run on a
different commit does not measure that head, and no row is carried over from a run that
measured something else.

Every row below was read from the GitHub Actions API on 2026-12-05 (Cairo). The job counts
are the run's own job list, not a summary.

## Per-head CI

| Ref  | Branch                             | Head SHA                                 | CI run      | Run # | Trigger      | Jobs | Result |
| ---- | ---------------------------------- | ---------------------------------------- | ----------- | ----- | ------------ | ---- | ------ |
| #37  | feat/s04-enforcement               | 901568c2d1d82c678592172763063adc56cb2946 | 47537189188 | 233   | pull_request | 8/8  | green  |
| #48  | fix/admin-enum-labels              | 4cfd42d14a19e9ac177bd8118738c5f101023b8c | 47543361320 | 248   | pull_request | 8/8  | green  |
| #36  | design/s04-werks                   | 8d40a12d8f08a5c30ca4c0a052bed1fd1147286d | 47544267422 | 252   | pull_request | 8/8  | green  |
| #57  | feat/s04-studio-compare-fitment-r2 | b5d264f12dc316fdfee8961db4320e1b3e1e9824 | 47534256420 | 229   | pull_request | 8/8  | green  |
| main | main                               | 03325532be82f4f7937488aa2101c7fb04b5b99a | 47545846366 | 255   | push         | 8/8  | green  |
| main | main                               | f48801201a8fe4d6419bf75a639f9e39f243224d | 47554750516 | 257   | push         | 8/8  | green  |

The eight jobs are the same set in every run: Lint/format/types; Dataset invariants; Database
in a postgres:16 container; API tests with the 80% coverage gate; Web build and Storybook
build; axe WCAG 2.2 with Lighthouse CI; Admin console e2e (Playwright); docker compose.

## Rows that stay separate

These measure different things on different hardware. They are never averaged, merged into
one another, or compared across rows.

- **CI row** - GitHub Actions, ubuntu-24.04, the runs in the table above.
- **Owner-device row** - the Lighthouse run on the owner's own machine: its own numbers, its
  own head, recorded with that head.
- **Sandbox / emulated row** - the software-WebGL emulation in /studio, labelled EMULATED. It
  is not a device measurement. Filled below for head `777a1921` (nine runs, three per LOD).
- **Real-device page row** - the recorded run on the real-device page
  (`apps/web/public/real-device`) on the owner's SM-A155F: one run per LOD, filled, and no head SHA
  can be named because the numbers came from a Drive-hosted HTML file and not from a checkout.
- **Real-device `/studio/measure` row (A15)** - still empty: it takes three runs per LOD and the
  head SHA those runs were made on, and one run on the real-device page does not fill it. Nine
  runs were made on head `777a1921` on a GPU-less host and are recorded in the emulated section
  below instead; they do not fill this row.

## /studio/measure runs, head 777a1921 (EMULATED)

Nine runs, three per LOD, taken 2026-12-06 00:23-00:28 EET on the web build of
`777a1921ca709c9ebfa08ba858075962e30c8a14` served at `localhost:3000` against the local API.
The page prints that SHA itself (`[data-build-sha]`), so the build names its own head.

This is the software-WebGL row, not the device row. The host has no GPU at all:
one Intel Xeon Platinum 8375C vCPU, no `/dev/dri`, renderer
`ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`,
headless Chromium 159, viewport 384x832 at DPR 1, 30 seconds per LOD. Nothing here is a
measurement of a phone, and it must never be averaged with the A15 rows.

| Run | LOD | triangles | GLB bytes | median fps | p5 fps | frame p95 ms | load ms |
| --- | --- | --------- | --------- | ---------- | ------ | ------------ | ------- |
| 1 | 0 | 36178 | 2053300 | 1.5 | 0.8 | 1231.5 | 486 |
| 1 | 1 | 13237 | 794132 | 1.9 | 0.9 | 1064.7 | 17488 |
| 1 | 2 | 5450 | 360840 | 2.3 | 1.3 | 769.2 | 89 |
| 2 | 0 | 36178 | 2053300 | 2.1 | 0.7 | 1436.4 | 527 |
| 2 | 1 | 13237 | 794132 | 1.9 | 1 | 1041.4 | 16209 |
| 2 | 2 | 5450 | 360840 | 2.3 | 0.9 | 1073.4 | 92 |
| 3 | 0 | 36178 | 2053300 | 4.2 | 0.7 | 1478 | 563 |
| 3 | 1 | 13237 | 794132 | 1.9 | 0.9 | 1085.8 | 17848 |
| 3 | 2 | 5450 | 360840 | 2.3 | 1 | 1022.8 | 89 |

Per LOD, the three medians: LOD 0 (36178 triangles) 1.5 / 2.1 / 4.2 fps; LOD 1 (13237)
1.9 / 1.9 / 1.9; LOD 2 (5450) 2.3 / 2.3 / 2.3. The spread on LOD 0 is the host, not the
scene: a single vCPU rasterising 36k triangles in software is competing with the browser
process for the same core. LOD 1 load is 16-18 s because the 794 KB GLB is re-fetched and
re-parsed every run while the service worker is still installing; LOD 2 is 89-92 ms from cache.

**The A15 row stays empty.** These numbers cannot fill it: the row asks for the owner's
SM-A155F, and a GPU-less single-core host rendering through SwiftShader answers a different
question. Filling it from here would be a number in a document that was not measured on the
device it names.
