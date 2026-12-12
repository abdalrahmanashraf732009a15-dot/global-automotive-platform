# VISION review: working notes for the bundle and the report

Working state for the review package. Not the report itself.

## The package the owner asked for

One file, `VISION-review-bundle.zip`, containing:

1. a full patch of the changes on their original paths. `git diff` alone drops
   untracked files, so `git add -N` runs first and `--binary` is used. A
   `git bundle create` of the whole branch goes in as well, because the patch is
   the readable form and the bundle is the complete one;
2. every new file, none of them left outside the patch;
3. the full list: modified / added / deleted;
4. the report: what each change is for and why;
5. the base SHA the work started from, and the last local commit SHA;
6. the tests actually run, with their commands and their output, and every test
   that failed or was not run;
7. before/after screenshots for the visible changes, as separate files.

The package must be tested by applying it to a clean clone of the same base
commit and running the gates there. A package that does not apply is not ready.
Nothing is pushed, no PR, no merge, no deploy, no repository settings touched.
The package does not mean the work is approved or ready to merge, and the report
says so in those words.

## The live site is not this branch

The repository has `has_pages=true` and a deployment on `gh-pages` at
`95592a320acef11d2e78d052e38d0e5e705486dc`; `https://abdalrahmanashraf732009a15-dot.github.io/global-automotive-platform/ar/`
answers 200 with the VISION title. So the report must say: the package is local,
unpushed work; the live site serves an older commit and is no evidence that these
changes shipped. Every "after" screenshot comes from the local build and says so
in its caption. Anything here that changes what a visitor sees (removing YOUR CAR
from the interface, the navigation, the studio) leaves the live site on the old
shape until someone deploys.

## Catalogue data counts to state

The report must give, in plain numbers: how many cars are in the data file, how
many are complete (22/22 fields), how many are drafts, and how many are in the
build the screenshots came from, plus which records were left out and why.

The data was frozen by the owner on 2026-12-10 at 14:20 Cairo (12:20Z). The
shipped file is that frozen file: 152 records, 101 complete, 10 in the catalogue,
41 drafts, so 111 are eligible and reach the site, across 26 marques. The file's
own counts agree with its array, and the home figures are counted from it in the
browser: 111 cars, 26 marques, 158 workshops.

Counted from the 111 eligible rows rather than all 152: 21 carry a published
price (13 EGP, 7 EUR, 1 SAR) and 90 carry a model year. The owner's
124-with-a-model-year figure counts all 152 records, so the two numbers count
different sets and neither is wrong.

One copy only, at the path the build reads:
`apps/web/src/data/cars-pass.json`, 964,822 bytes,
sha256 `affd9b34b3cdeb0e38e40f5391b9b5df9044f869169ff4d71f1dd36d9d93f3ef`,
frozen by the owner on 2026-12-10 at 14:20 Cairo (12:20Z). It is an input
snapshot, not a runtime source: the site reads the catalogue through
`lib/catalogue.ts`, and importing these records into PostgreSQL is a separate
step that needs the owner's approval and has not run. The per-car tier listing is
kept beside it in `docs/data/cars-pass-tiers-2026-12-10T1220Z.txt`; the duplicate
of the data file that used to sit there was removed so the patch carries one copy
instead of two.

Reading path is settled: API/PostgreSQL only, no dataset bridge at runtime. The
data file stays the importer's input.

## Decisions taken in this stretch

- The catalogue card keeps its price and sprint time: the gap was the projection
  and the schema, not the design. `/vehicles` was widened, and migration 0006
  adds the four nullable columns the card needs.
- Migration 0006 is a file on the branch only. It has not been applied to any
  shared or production database, and needs the owner's approval before it is.
- Garage and compare are deferred, the studio is experimental and out of the main
  navigation, and the studio answers `noindex, nofollow`.

## Verified, with the command that verified it

- Migration chain 0001..0006 applies in order; 0006 adds four nullable columns and
  three constraints and removes nothing; its own Down Migration returns the schema
  to the byte-for-byte state before it. `node scripts/verify-migration-0006.mjs`
  (verified on PGlite, Postgres WASM, not on a server).
- The widened projection returns the figures a record carries and null, not zero,
  for the ones it does not. Same script, same run, raw output in
  `docs/evidence/migration-0006-verify.txt`.
- Image rights: 228 records covering 135 distinct files; no record points at a
  missing file; all 104 published images under `apps/web/public` have a record.
- No generated Nissan Patrol image exists anywhere in the repository. The five
  generated vehicle renders carry no manufacturer mark on any grille or wheel,
  and the car page prints, in both locales, that images are illustrative renders
  and not official manufacturer photography.
- 42 page/viewport/locale combinations (7 pages x 390/768/1440 x en/ar): zero
  horizontal scroll. One real finding: on the home page in Arabic at 390 the
  search field sits at left -27 and right 335, clipped by the page rather than
  laid out inside it.

## The package method, proven before it is built

`scripts/build-review-bundle.sh` builds the zip and refuses to build it when the
package is not sound. Tested on the real base: base
`5499487e4403c21bf9158b64c21af28c93c2719a` (also the current main), head
`57f0749`, patch of 198 files built with `git add -N` then `git diff --binary`,
applied to a clean clone of the base, and typecheck, format:check and test:phase
ran green inside that clone. The script stops and leaves no zip if the patch does
not apply or a gate fails.

## Still open

- Switching the catalogue page from the data file to `/vehicles`. The real
  service's projection now returns the card's figures (proven on PGlite), but the
  page can only be verified against an API that serves them: the local fixture
  still serves the old shape, so the switch and its screenshots need a fixture
  that mirrors the widened projection, or an isolated database behind the API.
  The report must say which one produced any screenshot.
- The Arabic home search field overflowing at 390, above.
- Pushing the branch: no write credential in this environment. The GitHub account
  is connected and not read-only, but the GitHub tool family has no action that
  creates a branch or a commit, so the branch needs a token with `repo` scope, or
  the owner pushes it.
