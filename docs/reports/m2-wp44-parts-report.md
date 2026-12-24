# M2 WP44 — parts expansion (order 056)

Branch `feat/m2-wp44-parts`, migration `0028_parts_expansion.sql`. Written 16 December 2026.

## What the order asked for, and what is here

| Target from order 056                                  | Delivered                                                                 | Where it comes from                                       |
| ------------------------------------------------------ | ------------------------------------------------------------------------- | --------------------------------------------------------- |
| 100 `product_categories`, curated by the supervisor    | 100, already written by the WP21 seeder on this base                      | `scripts/parts/categories.ts`, one Wikipedia article each |
| 10,000 `products` with part numbers                    | **539**                                                                   | NGK spark plug catalogue, 2026-2027                       |
| 10,000 `compatibility_records` (sparse fitment matrix) | **7,260 sourced claims**, ready to write; **0 written** (see the blocker) | same catalogue, application rows                          |
| Every row carries `source_id` and `unverified`         | Yes, on every row in both feeds                                           | `scripts/parts/validate-parts.ts`                         |
| Migration has a written plan in the PR description     | Yes                                                                       | pull request body                                         |
| `0028` exists on this branch and nowhere else          | Yes                                                                       | `packages/db/migrations/0028_parts_expansion.sql`         |

The numbers above are printed by a run of `pnpm validate:parts`, not counted by hand.

## The source

**NGK Spark Plug & Glow Plug Catalogue 2026-2027** (Niterra / NGK Spark Plug Europe).
<https://www.ngkntk.com/fileadmin/general_content_all_countries/catalogues/2026/ngk_catalogue_sparkplugglowplug_2026-2027_en.pdf>
Read 2026-12-16. Licence reading: `proprietary-source`. The document grants no reuse, so nothing is
redistributed: what is recorded is the part type, the stock number, the vehicle make, the model
series, the engine variant, the model years and the printed page. No page text, image or logo is
copied into the catalogue. The reading is in `scripts/parts/provenance.ts` under
`ngk-catalogue-2026`.

Every row cites `…pdf#page=N`, the printed page a reviewer opens to check it.

### How the catalogue was read

`scripts/parts/catalogue-ngk.ts` reads the text `pdftotext -layout` extracts, because the columns are
what makes a row a row. The application sections are the two the catalogue's own contents list:
printed pages 173-634 (spark plugs) and 635-948 (glow plugs). From them:

- 19,208 application rows were read, each with its make, model series, engine variant, kW, cylinders
  and model-year range;
- **539 distinct spark plug part numbers** (part type + NGK stock number), one product per number, on
  the first page that prints it;
- **7,260 fitment claims**, one per (part, make, model series, first model year);
- **1,715 model series across 71 makes**, on **447 distinct pages**.

### What was deliberately left out

| Left out                                           | Count      | Why                                                                                                                                                               |
| -------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Glow plugs                                         | 42 parts   | The 100-category taxonomy has no glow plug. A product cannot be filed under a category that does not exist, and the taxonomy is the supervisor's.                 |
| Rows whose model line lists several series at once | 4,452 rows | The page says at least one of `AYGO, CAMRY, C-HR` takes the plug; it does not say which engine belongs to which. Claiming all of them would be inventing fitment. |
| Rows with no make or model line above them         | 8 rows     | The page does not say which vehicle they belong to.                                                                                                               |

## The blocker on `compatibility_records`

The claims are sourced and committed, and nothing is written to the table yet. Two reasons, in the
order they bite:

1. **The vehicle catalogue does not hold these cars.** `buildCompatibility` resolves a claim through
   `brands.slug → vehicle_models.slug → generations.code`. The seeded database holds five vehicles
   (GR86, Civic Type R, MX-5, Mustang, CR-V) with a generation each. NGK lists 1,715 model series;
   almost none of them has a generation in the catalogue, so the builder reports them unresolved
   rather than inventing a vehicle. WP41 adds models, not generations, so this does not close by
   itself.
2. **The builder could not have written a row even for a car it resolved.** `buildCompatibility`
   inserted `generation_id` _and_ `production_year_id`. `ck_compat_exactly_one_scope` (0001) counts
   the four scope columns and allows exactly one, so every insert it ever made was refused. This
   branch fixes it: the generation is the scope, the model year is checked against the generation's
   own `start_year`/`end_year` and recorded in `fitment_notes`, and the insert is idempotent on
   `(product_id, generation_id)`.

So the honest count for the table today is **0 written of 7,260 sourced**, and the work that unblocks
it is catalogue coverage, not more parts data. What would close it: generations and model-year ranges
for the model series the claims name. The catalogue's own rows carry a model-year range per engine
variant, so a later package could source those ranges from the same pages instead of guessing them.

## Why 539 and not 10,000 products

Every free, citable source of real part numbers that could be downloaded and read was tried:

| Source                                                 | Result                                                                                                                                         |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| NGK 2026-2027 catalogue (PDF)                          | read; 539 spark plug part numbers                                                                                                              |
| MANN-FILTER catalogues and cross-reference list (PDF)  | refused the download (`HTTP 406`)                                                                                                              |
| Gates timing belt replacement guide (PDF)              | refused the download (`HTTP 503`)                                                                                                              |
| Bosch aftermarket catalogue                            | not a document: an interactive catalogue application that needs a session                                                                      |
| DENSO spark plug catalogue (PDF)                       | downloadable, not read in this package; the next source to add, same shape of table                                                            |
| TecDoc, ACES/VCdb, DataOne, commercial parts databases | carry 10,000+ real part numbers with fitment, and every one of them is paid. The $0 budget and the no-paid-licence rule put them out of scope. |

One manufacturer catalogue lists a few hundred part numbers because a manufacturer makes a few
hundred part numbers. Reaching 10,000 honestly means reading on the order of twenty manufacturer
catalogues, one parser per layout, and each one carrying its own licence reading. That is the real
shape of the work, and it is a decision for the supervisor rather than something to pad here.

Two things this package does **not** do, on purpose: it does not invent part numbers
(`WP44-000001`) or names (`Engine Oil #1`), and it does not clone one real part into many rows. A
product is a part number the catalogue prints, once.

## What is verified

- `pnpm validate:parts` — every row names a page of the catalogue, every part number is the shape the
  catalogue prints, every category is one of the 100, no sku or part number twice, no claim for a
  part that is not in the feed, no claim twice. 539 products, 7,260 claims, 0 errors.
- `parts-importer.ts --feed … --dry-run` — 539 accepted, 0 refused.
- `compatibility-builder.ts --claims … --dry-run` — 7,260 accepted, 0 refused.
- `scripts/parts/tests/catalogue-ngk.test.ts` — 14 tests, including the refusals: an invented part
  number, a category outside the 100, a row with no page, a claim for a missing part, a duplicate.
- Spot check against the document: printed page 303 prints `1.8 16V … TR5A-10 0005`, and the feed
  carries `NGK-0005 / TR5A-10` on page 303.

**Not verified here:** no row counts from a live database. No PostgreSQL server is reachable from the
sandbox this was built in, so `0028` was not applied to a database in this environment. The CI
`Database` job applies every migration, runs the constraint suite, the rollback test and the seed;
that job is the check that `0028` applies and reverses cleanly.

## M2 debt this package names rather than hides

- `ck_compat_provenance` is `NOT VALID` on `compatibility_records`: a database that already holds a
  verified fitment from before 0028 cannot satisfy it, and a VALID check would stop the migration
  there rather than let the old rows stand. Every new insert and every update is still refused. The
  constraint suite's fitment fixtures now carry a source, a page and a fetch day, which is what made
  the suite green again after the first CI run on this branch.
- `data/parts/` does not exist: the feed lives in `scripts/parts/feeds/` because the dataset tools
  own `data/` and regenerate it.
