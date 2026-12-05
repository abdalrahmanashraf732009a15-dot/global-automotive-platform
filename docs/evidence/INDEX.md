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
  is not a device measurement.
- **Real-device page row** - the recorded run on the real-device page
  (`apps/web/public/real-device`) on the owner's SM-A155F: one run per LOD, filled, and no head SHA
  can be named because the numbers came from a Drive-hosted HTML file and not from a checkout.
- **Real-device `/studio/measure` row (A15)** - still empty: it takes three runs per LOD and the
  head SHA those runs were made on, and one run on the real-device page does not fill it.
