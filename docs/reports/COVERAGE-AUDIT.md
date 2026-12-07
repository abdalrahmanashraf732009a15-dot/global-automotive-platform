# Coverage audit (phase 12)

Measured from the coverage artifact of run 47718989368 (the 8/8 green run on `925bb09`), not from a
local run: the API suite needs the Postgres container, so CI is the only place the numbers exist.

## What the numbers actually cover

The 80% gate applies to `apps/api` only. It reports 42 source files, 983 lines, 32 of them fully
covered. The gate passes. Two things the percentage hides:

**Branch coverage is the weak axis, not line coverage.** The seven thinnest files by line coverage
are also the thinnest by branch, and for three of them the branch figure is far worse than the line
figure:

| File                                | Lines | Line % | Branch % |
| ----------------------------------- | ----- | ------ | -------- |
| `src/media/image-processing.ts`     | 26    | 73.1   | 56.8     |
| `src/config/auth-throttle.ts`       | 6     | 83.3   | 62.5     |
| `src/media/storage.ts`              | 15    | 86.7   | 50.0     |
| `src/builds/builds.service.ts`      | 21    | 90.5   | 90.0     |
| `src/common/logger.ts`              | 12    | 91.7   | 100.0    |
| `src/media/media.controller.ts`     | 41    | 92.7   | 50.0     |
| `src/media/media-upload.service.ts` | 81    | 93.8   | 80.4     |

`image-processing.ts` is the one that matters: it is the upload pipeline's resize/convert path, it
has the lowest line coverage of anything in the API, and its branches are the format and size
fallbacks that only run on unusual inputs. `media.controller.ts` at 50% branch coverage is the
other one worth a test: the untested branches are error paths.

**`apps/web` has no unit tests at all.** `npm -w @gap/web run test:a11y` runs `scripts/axe.mjs`,
which needs a running app; `test:phase` runs `node --test scripts/check-phase.test.mjs`, which
checks a phase document, not application code. `find apps/web/src -name '*.test.*'` returns zero.
Everything the web app does with data — the `?make=` filter in `CarsBrowser`, `completenessByModel`,
the LOD policy in the studio — is covered only indirectly, by Playwright against the admin console
and by axe against the rendered pages. That is how the `/ar/cars` hydration cost went unnoticed: no
test asserts what the page renders on first paint.

## Not covered, and not a gap

`apps/api/src/marketplace`, `community` and `parts` are `@Module({})` with no controllers, no
providers and no routes. They are named in the architecture docs and registered in `app.module.ts`,
so they appear as product surface, but there is no code in them to test. Recorded here so a later
audit does not read "no tests" as "untested code".

`packages/db` is measured by the 11-check seed suite (integration, run in the Postgres container),
not by line coverage. The 76 constraint tests are likewise behavioural.

## What this phase recommends

1. ~~Add tests to `apps/web` for the two pure functions and one component that carry product logic.~~
   **Done** in `eef23f0`: thirteen tests over three suites run by `node --test
--experimental-strip-types` in the quality job. The filter moved out of the component into
   `apps/web/src/lib/car-filter.ts` so it could be tested at all.
2. Raise branch coverage on `image-processing.ts` and `media.controller.ts` before adding features
   to the media path, and treat 80% lines as the floor rather than the target.
3. Keep the three empty modules out of coverage discussions until they have code.

None of this is changed here: the gate stays at 80%, and no test was removed or weakened.
