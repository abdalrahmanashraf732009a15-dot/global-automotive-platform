# WP50 — the catalogue reads the database, in one place

Order 058/060. Branch `feat/m2-wp50-catalog-db`, off `feat/vision-phase-a`
(`612812c3aa171d3e6465d0ae778e7c24c87c89a4`). Pull request against
`feat/vision-phase-a`, never `main`.

## The bug this closes

Some pages read the committed snapshot `apps/web/src/data/cars-pass.json` and some
read the API, which reads Postgres. The same car could therefore print one year,
one trim or one price on the grid and another on its own page: two truths about
one record, with nothing on screen saying which page was right. The car page made
it worse by preferring the snapshot row when it held the id and only falling back
to the API for ids it did not.

## What changed

**`apps/web/src/lib/catalog.ts` — the one client.** Every vehicle read in the web
app goes through it, and every read in it goes to the API:

| Function                            | What it does                                                               |
| ----------------------------------- | -------------------------------------------------------------------------- |
| `getAllVehicles()`                  | the whole catalogue, walking the list endpoint's 100-row pages             |
| `getVehicleById(id)`                | one record, or `null` when the catalogue has no such car                   |
| `searchVehicles(query, options?)`   | the database's own free-text search (`search_catalog`, pg_trgm + unaccent) |
| `queryVehicles(filters)`            | the list endpoint's filters, for the advanced search                       |
| `filterVehicles(vehicles, filters)` | narrows a list the page already holds (the markets page's own controls)    |

There is no fallback. When the API is down these calls reject, and the pages that
already had an "unavailable" state say the catalogue did not answer. Reading the
snapshot instead would hide a broken API behind a page that still looks right,
which is the failure this package exists to remove.

**Readers moved, one by one.**

- `cars/page.tsx` — `getAllVehicles()`; the existing unavailable/timeout states are unchanged.
- `cars/[id]/page.tsx` — `getVehicleById(id)` for the page and its metadata; the
  snapshot branch is gone, so a car page has exactly one source. Similar cars and
  the static-params list come from `getAllVehicles()`.
- `search/page.tsx` — facets from `getAllVehicles()`, results from `queryVehicles(apiQuery(filters))`.
- `cars/compare/page.tsx` — rows built with the existing `toCatalogueItem`, from `getAllVehicles()`.
- `[locale]/page.tsx` (home) — the hero counts, the brand row, the body and market
  selects and the featured band all read one `getAllVehicles()` result for the request.
- `markets/page.tsx` — rows from `getAllVehicles()`; the country, currency and text
  controls now go through `filterVehicles`.
- `FeaturedVehicles` and `CompareBoard` take their rows from the pages above, which
  now hand them API records; neither component reads a file, and neither gained a
  data path of its own.

**`apps/web/src/lib/catalogue.ts` deleted.** It was the only thing that imported the
snapshot, and leaving a second client in the tree is how the two truths came back.

`apps/web/src/data/cars-pass.json` stays in the repository for the record. Nothing
reads it.

## Tests

`apps/web/tests/catalog.test.ts` (five tests, run against a live API):

1. the API returns a real list — non-empty, unique ids, every row with id, make, model and market;
2. an unknown id returns `null`;
3. a search returns results (searching for the make of the first vehicle in the catalogue);
4. nothing under `apps/web/src` reads `cars-pass.json` (the snapshot itself is data, not a reader);
5. the client rejects when the API is down — the no-fallback rule as a test.

The web build job runs them after the API is up, so the "real list" is the seeded
database, not a fixture.

## Fields the database does not carry

Moving to the API lost nothing that existed, but four things the snapshot held are
not in the API's records today, and the pages now say so rather than filling them in:

- **segment** — the markets page's category control has no options until the
  catalogue carries a segment; the page prints its own "no matches" line if one is forced.
- **engine name, top speed, seats, doors** — the car page prints its
  "not published by the manufacturer" line for the first, and draws no tile for
  the rest, which is the rule the page already followed for missing figures.

## Rendering

The home page, the markets page and the compare page used to be baked at build
time from the file. They now read the API on every request (`dynamic =
'force-dynamic'`): a build with no API would otherwise bake a page of zeros, and
the deployment that builds the web app has no API of its own. A request with no
API fails to the error boundary, which is the rule this package is built on; the
page never reads a file instead. `cars`, the car page and `search` keep the states
they already had (an "unavailable" block, a timeout block, and 60 s revalidation).

## Local gates

`pnpm lint`, `pnpm format:check`, `pnpm typecheck` — all green on the head of this
branch. `next build` with no API reachable — green, and the three pages above come
out dynamic rather than failing the build. With an API serving records, `/ar`,
`/ar/markets`, `/ar/cars`, `/ar/cars/compare` and `/ar/cars/<id>` all render the
API's rows (checked against a stand-in API server, since this machine has no
Postgres).

`node --import tsx --test apps/web/tests/catalog.test.ts` — 5/5 against a stand-in
API server here. The hosted run on the pull request is the record for the five
tests against the real seeded database, and for the jobs that need services
(Database, API, compose, web build). The file-walking test also runs in the
quality job, which needs no services.

## What this package does not do

- No price or market logic: the price and market rules on every page are the ones
  that were already there, moved onto the API's field names, not rewritten.
- No merge, no deploy, no change to the shared database, no migration.
- No renaming of any CI job, including the Database job whose name carries the
  constraint-test count.
