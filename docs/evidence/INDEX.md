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
  (`apps/web/public/real-device`) on the owner's SM-A155F/DSN (recorded at the time as SM-A155F; the About screen reads SM-A155F/DSN, the dual-SIM variant of the same device): one run per LOD, filled, and no head SHA
  can be named because the numbers came from a Drive-hosted HTML file and not from a checkout.
- **Real-device `/studio/measure` row (A15)** - The row is filled on this branch; the three runs were taken at head `8525b8b`. Samsung Galaxy A15 (SM-A155F/DSN, the dual-SIM variant of SM-A155F), Android 16 with One UI 8.5, build BP4A.251205.006.A155FXXSCEZH3, Chrome 158.0.0.0, Mali-G57 MC2 through ANGLE, 90 Hz panel. On /studio/measure at build 8525b8b4c18edcd13fd02e0564873cd7418bb0f2, three consecutive runs covering all three detail levels (36,178 / 13,237 / 5,450 triangles; 2,053,300 / 794,132 / 360,840 bytes) each held the display refresh rate: median 90.1 fps in all nine measurements, frame-time p95 between 12.6 and 13.0 ms, 2,594 to 2,684 frames per 30 second level. The device is not GPU-bound on this scene at any detail level. The measurement is refresh-capped and does not measure headroom above 90 fps or the relative cost of the three levels. **Refresh cap, stated:** 90.1 fps is the panel's 90 Hz refresh rate, so this row says nothing about headroom above 90 fps and does not rank the three levels by cost.
  The nine emulated runs on head `777a1921` in the section below are a different harness on a
  GPU-less host and stay separate.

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
| 1   | 0   | 36178     | 2053300   | 1.5        | 0.8    | 1231.5       | 486     |
| 1   | 1   | 13237     | 794132    | 1.9        | 0.9    | 1064.7       | 17488   |
| 1   | 2   | 5450      | 360840    | 2.3        | 1.3    | 769.2        | 89      |
| 2   | 0   | 36178     | 2053300   | 2.1        | 0.7    | 1436.4       | 527     |
| 2   | 1   | 13237     | 794132    | 1.9        | 1      | 1041.4       | 16209   |
| 2   | 2   | 5450      | 360840    | 2.3        | 0.9    | 1073.4       | 92      |
| 3   | 0   | 36178     | 2053300   | 4.2        | 0.7    | 1478         | 563     |
| 3   | 1   | 13237     | 794132    | 1.9        | 0.9    | 1085.8       | 17848   |
| 3   | 2   | 5450      | 360840    | 2.3        | 1      | 1022.8       | 89      |

Per LOD, the three medians: LOD 0 (36178 triangles) 1.5 / 2.1 / 4.2 fps; LOD 1 (13237)
1.9 / 1.9 / 1.9; LOD 2 (5450) 2.3 / 2.3 / 2.3. The spread on LOD 0 is the host, not the
scene: a single vCPU rasterising 36k triangles in software is competing with the browser
process for the same core.

**The LOD 1 load time has no verified cause.** LOD 1 at 794,132 bytes takes 16 to 18 seconds while
LOD 0 at 2,053,300 bytes takes about 500 ms and LOD 2 at 360,840 bytes takes 89 to 92 ms. The
explanation this row used to carry — the service worker still installing, so LOD 1 is re-fetched and
re-parsed — does not survive its own table: LOD 0 is measured first in each run and is fast, and the
smallest file is the fastest of the three. This row does not know why LOD 1 takes seventeen seconds.
The number stands alone and the cause is unknown.

**These numbers do not fill the A15 row.** The row asks for the owner's device, and a GPU-less
single-core host rendering through SwiftShader answers a different question. The row is filled on
this branch; the three runs were taken at head `8525b8b`. They are the owner's own Galaxy A15,
above. Filling it from here would be a number in a document that was not measured on the device it
names.

**Recorded as a standing fragility, not a flake and not closed.** The first of the three readings is
below 0.95 in six of the seven runs above (0.82, 0.71, 0.87, 0.84, 0.72, 0.93; the seventh is 0.99),
while the second and third are 0.97 to 1.00 in all seven. The median of three is the only thing standing
between that gate and red. Nothing was changed to make it pass and nothing should be: the fragility is
the finding.

## Lighthouse `/ar` performance, readings across runs

The register records an Arabic Lighthouse flake: run 47187301252, head `1bf4cb46`, `/ar` performance
median 0.890 against the 0.9 gate, readings 0.89 / 0.81 / 0.97. Nothing was changed to make it pass
afterwards, and the gate is still a median of 3 with no retry.

**Not reproduced.** Seven CI runs that printed a `/ar` performance line, read from the job logs on
2026-12-06, 21 individual readings in total:

| Head      | Run         | `/ar` readings   | Median | Gate |
| --------- | ----------- | ---------------- | ------ | ---- |
| `012e14d` | 47577599159 | 0.82, 1.00, 1.00 | 1.000  | PASS |
| `3f19719` | 47577201066 | 0.71, 0.99, 0.98 | 0.980  | PASS |
| `6f43dbc` | 47576396060 | 0.87, 1.00, 1.00 | 1.000  | PASS |
| `ada62b3` | 47575765377 | 0.84, 1.00, 1.00 | 1.000  | PASS |
| `cc116da` | 47575763167 | 0.72, 0.99, 0.99 | 0.990  | PASS |
| `98c39cc` | 47575574780 | 0.99, 0.97, 0.97 | 0.970  | PASS |
| `59ee324` | 47572469200 | 0.93, 1.00, 1.00 | 1.000  | PASS |

No median below 0.970, so the 0.890 did not recur in these seven runs. Run 47576395457 (head
`a66d6f6`) passed the job but its log line was not captured in this sweep, so it is left out rather
than filled in.

**What the 21 readings do show.** The first of the three readings is below 0.95 in six of the seven
runs (0.82, 0.71, 0.87, 0.84, 0.72, 0.93; the seventh is 0.99), while the second and third readings
are 0.97 to 1.00 in all seven. The median of 3 absorbs that, which is why the gate passes. The
recorded failure's own readings, 0.89 / 0.81 / 0.97, are the same shape with the first-run penalty
landing on two of the three runs instead of one. That is a description of the numbers, not a
runner-level cause: the cause of the 0.890 remains unverified.

**Two limits on this.** A same-head repeat on CI is not available to this account: `gh run rerun`
returns "cannot be rerun; Resource not accessible by personal access token", so the seven runs above
are seven heads on the same workflow and the same `ubuntu-24.04` image, not seven repeats of one
head. And a local run of the same gate on this host gave `/ar` performance 0.67 / 0.77 / 0.80, median
0.77: a single vCPU rasterising in software, so a local performance reading here says nothing about
the CI number and the gate cannot be exercised meaningfully for performance on this machine.

The hour-20 index, which lists every artifact in this programme with its head and names the gaps,
is at `docs/evidence/HOUR-20-INDEX.md`.
