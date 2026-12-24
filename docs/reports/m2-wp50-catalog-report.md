# WP50 — the catalogue reads the database, in one place

Order 058/060, revised by order 062. Branch `feat/m2-wp50-catalog-db`, rebased onto
`feat/vision-phase-a` (`812afb673fb98a6385dc5cf81ba524094fa3e82a`). Pull request
against `feat/vision-phase-a`, never `main`.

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
- `[locale]/page.tsx` (home) — the hero counts, the brand row, the body select and
  the featured band all read one `getAllVehicles()` result for the request.
- `markets/page.tsx` — rows from `getAllVehicles()`; the country and text controls
  now go through `filterVehicles`. (The page answers 404 while `FEATURES.MARKETS` is
  off, which is the state order 060 WP55 left it in.)
- `FeaturedVehicles` and `CompareBoard` take their rows from the pages above, which
  now hand them API records; neither component reads a file, and neither gained a
  data path of its own.

**`apps/web/src/lib/catalogue.ts` deleted.** It was the only thing that imported the
snapshot, and leaving a second client in the tree is how the two truths came back.

`apps/web/src/data/cars-pass.json` stays in the repository for the record. Nothing
reads it.

## Tests

`apps/web/tests/catalog.test.ts` (six tests, run against a live API):

1. the API returns a real list — non-empty, unique ids, every row with id, make and model;
2. an unknown id returns `null`;
3. a search returns results (searching for the make of the first vehicle in the catalogue);
4. nothing under `apps/web/src` reads `cars-pass.json` (the snapshot itself is data, not a reader);
5. the client rejects when the API is down — the no-fallback rule as a test;
6. the five figures the snapshot carried reach the API per field, and a figure a
   record does not state stays null instead of becoming a zero.

The web build job runs them after the API is up, so the "real list" is the seeded
database, not a fixture.

## What moving to the database lost, and how it is restored

Moving the pages onto the API lost four figures, and this package's first version
said it had lost nothing. It had: the importer
(`packages/db/scripts/import-cars-pass.mjs`) never wrote seats, doors, top speed or
the engine's name, and the API never selected the model's segment, so the moment
every page read the database instead of the snapshot those values were gone from
the product. Of the 152 records in the snapshot, 144 state seats, 125 state doors,
120 state a top speed, all 152 name an engine and all 152 carry a segment.

Order 062 sent it back, and the fix is data, not wording:

- **`0041_vehicle_figures.sql`** adds `seats`, `doors` and `top_speed_kmh` to
  `vehicle_configurations`, beside the acceleration and the price a configuration
  already carries, each with a range check that allows NULL (a record that states
  no figure stays NULL; nothing defaults one).
- **The importer writes them** from the snapshot, and names the document each
  figure came from: a `data_sources` row per cited URL, with a
  `proprietary-source` licence reading (order 010 §0.6) and the document's own line
  about each figure in its notes, and `vehicle_configurations.source_id` pointing
  at it. A re-run fills a figure a row is missing and never overwrites one it has.
- **`vehicle_models.segment` is filled** from the same record. The column has
  existed since 0001 and had always been NULL, which is why the markets page's
  category control had no options.
- **The API returns all five** (`segment`, `engineName`, `seats`, `doors`,
  `topSpeedKmh`) on the list and the detail, so no page has to reach past it.
- **The pages print them again**: the car page's seats, doors and top-speed rows
  and tile, the home band's engine chip, and the markets category control, which
  now lists the segments the catalogue holds.
- **The card mapper carries the segment** (`toCatalogueItem`): it hardcoded
  `segment: null`, so the catalogue grid's sports and luxury tabs matched nothing
  while the API was returning the value. The follow-up on order 062 named it, and
  `catalog.test.ts` now fails if a card drops the segment its record holds.
- **The web build job imports the catalogue** (`pnpm db:import:catalogue`) after
  seeding, so the API under test carries the real catalogue rather than the five
  curated seed cars, and `catalog.test.ts` fails if the figures or the segment are
  missing or if a figure comes back as a zero instead of null.

## Rendering

The home page, the markets page and the compare page used to be baked at build
time from the file. They now read the API on every request (`dynamic =
'force-dynamic'`): a build with no API would otherwise bake a page of zeros, and
the deployment that builds the web app has no API of its own. A request with no
API fails to the error boundary, which is the rule this package is built on; the
page never reads a file instead. `cars`, the car page and `search` keep the states
they already had (an "unavailable" block, a timeout block, and 60 s revalidation).

## The build's own API calls, and the 429 it earned

The car page used to build its "similar" row by pulling the whole catalogue and
filtering in memory. With the catalogue in the database, `next build` prerenders
one car page per vehicle, so each of those pages paged the list endpoint twice
before fetching its own record, and the API's server bucket (WP51, 1000 requests a
minute per source IP) refused the build at page 144 of 288:
`Error: API /vehicles/<id> 429`. The rate limiter was working as designed; the
build was greedy. The row is now one filtered four-row query
(`queryVehicles({ body, take: 4 })`), which is also the API's own filter instead of
a filter over a copy.

Two things that came out of it, both fixed here:

- the `Web build` step ran `pnpm ... build 2>&1 | tee`, so it reported `tee`'s exit
  status and went green on a build that had died. It now runs with `set -o pipefail`,
  which fixes a false pass rather than adding a check.
- the bundle-budget step that went red afterwards was telling the truth: there was
  no route table in the log because the build stopped before printing one. No budget
  entry was changed; the gate's coverage of the car routes is unchanged.

The fix was not enough on its own: the build still died at page 144 of 288, because
`next build` renders in parallel workers that do not share a fetch cache, so every
prerendered car page costs its two requests once per worker. Prerendering the whole
catalogue at build also does not scale to the 300+ models the catalogue is heading
for, so the car page now prerenders the first twelve (`PRERENDERED_CARS`) and the
rest render on demand and are cached for 60 s by the route's own `revalidate`. Same
HTML, built when someone asks for it.

The next package that adds a prerendered page should assume the build shares one
rate-limit bucket with everything else the web server asks for, and that a page
prerendered N times costs N times its requests.

## Local gates

`pnpm lint`, `pnpm format:check`, `pnpm typecheck` — all green on the head of this
branch. `next build` with no API reachable — green, and the three pages above come
out dynamic rather than failing the build. With an API serving records, `/ar`,
`/ar/markets`, `/ar/cars`, `/ar/cars/compare` and `/ar/cars/<id>` all render the
API's rows (checked against a stand-in API server, since this machine has no
Postgres).

`node --import tsx --test apps/web/tests/catalog.test.ts` — the five tests that do
not need a database pass here against a stand-in API server; the figures test needs
the imported catalogue and runs in the web build job. The hosted run on the pull
request is the record for the six tests against the real seeded and imported
database, and for the jobs that need services (Database, API, compose, web build).
The file-walking test also runs in the quality job, which needs no services.

## What this package does not do

- No price or market logic: the site publishes one market and no amount (order 060
  WP55/WP56), the API answers with neither, and nothing in this package adds a price,
  a currency or a market filter back. `filterVehicles` narrows on the fields the API
  does answer.
- No merge, no deploy, no change to the shared database, no migration run anywhere
  but CI. `0041` and the import are the operator's to run:
  `pnpm db:migrate:deploy && pnpm db:import:catalogue`.
- No renaming of any CI job, including the Database job whose name carries the
  constraint-test count.
