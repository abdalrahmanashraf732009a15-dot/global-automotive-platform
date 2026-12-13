# WP4 — Arabic catalogue search, PostgreSQL-native

Order 007, work package 4. Branch `feat/m1-wp4-ar-search`, cut from
`origin/feat/vision-phase-a` at `b143fddf` (the merge of 0010). One pull request
against `feat/vision-phase-a`. Nothing merged, nothing on `main`, no tag, no
force push.

## What the order asked for, and what exists

| Requirement                                                                                                  | Where it is                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Search inside PostgreSQL only, no external search service                                                    | `packages/db/migrations/0011_search_functions.sql`; no dependency added to any `package.json`, no client for Algolia / Meilisearch / Elastic anywhere in the tree |
| `pg_trgm` + `unaccent`                                                                                       | Created by 0011, with trigram indexes on the four text columns the search compares and on `translations.value` for `ar`                                           |
| Hand-built Arabic synonym dictionary                                                                         | `apps/api/src/search/arabic-normalizer.ts`, `DICTIONARY`, every group the order lists                                                                             |
| `ArabicNormalizer`: أ/إ/آ → ا, ة → ه, ى → ي, no tashkeel, one space, lowercase, `expandSynonyms`             | Same file; the database mirrors the same rules in `search_normalize()` and a test asserts the two agree                                                           |
| `SearchService` + `SearchController` + `SearchModule`, `GET /search?q=…&scope=all\|vehicles\|models\|brands` | `apps/api/src/search/`                                                                                                                                            |
| Under 200 ms per query                                                                                       | Measured below: worst median 30.83 ms, worst single run 47.26 ms                                                                                                  |
| 20 real queries with real results and real time, no invented numbers                                         | Two tables below, generated from the responses themselves                                                                                                         |

## How the search works

1. The API folds the query with `ArabicNormalizer.normalize`, expands it with
   `expandSynonyms` (the dictionary), strips the `LIKE` metacharacters from each
   term, and sends the terms plus the category words it found ("vehicle",
   "part") to the database.
2. `search_catalog(p_terms, p_concepts, p_scope, p_limit)` matches those terms
   against brands, vehicle models, vehicles (brand + model + trim +
   transmission + drivetrain text) and, under `scope=all` with the part concept,
   published parts. Matching is exact > document prefix > word prefix >
   substring > trigram similarity, so a misspelling still lands.
3. Arabic names that are not in the dictionary are read from `translations`
   (`locale_code = 'ar'`, `field = 'name'`), so a row named in Arabic is
   findable without touching the migration.
4. One `COUNT(*) OVER ()` rides along, so `total` is the whole match set, not
   the page.

Scopes: `vehicles`, `models`, `brands` narrow to that kind. `all` searches
everything. A bare "سيارة"/"car" carries the vehicle concept and returns the
catalogue at a score below any named match; "قطع غيار"/"parts" does the same for
published parts.

## Reproducing the tables

The 20 queries are a runnable file, not a table in a document:

- `scripts/search/test-queries.sql` — raw SQL, one block per query, with the terms
  and category words the API sends for it. `psql "$DATABASE_URL" -f scripts/search/test-queries.sql`
  runs all twenty and prints every row.
- `scripts/search/run-queries.ts` — reads that file, runs each query once to warm
  up and then five times, and prints the rows, the median, the slowest run and a
  summary: `npx tsx scripts/search/run-queries.ts --database-url "$DATABASE_URL"`.

The raw outputs of both runs are in this pull request as evidence:
`docs/reports/evidence/wp4/run-queries-seed.txt` and
`docs/reports/evidence/wp4/run-queries-fixture.txt`. The database checks are in
`docs/reports/evidence/wp4/db-checks.txt`, the API suite and its coverage table in
`docs/reports/evidence/wp4/api-tests-coverage.txt`.

## The 20 queries, on the seeded catalogue (migrations 0001–0011 + `pnpm db:seed`)

Real numbers from the running API, not estimates: each query ran 5 times after
one warm-up call; the table shows the median of the 5 and the slowest of the 5.
The seeded catalogue is five cars — Toyota GR86, Honda Civic Type R, Honda CR-V,
Mazda MX-5, Ford Mustang — so a brand the seed does not carry returns **0**, and
that is written as 0 rather than dressed up.

| #   | Query          | Rows | Top results                                                                                                                              | Median ms | Max ms |
| --- | -------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------ |
| 1   | `سيارة`        | 5    | vehicle: Ford Mustang (2024 · GT); vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol)); vehicle: Honda Civic Type R (2023 · Touring) | 30.83     | 45.49  |
| 2   | `عربية`        | 5    | vehicle: Ford Mustang (2024 · GT); vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol)); vehicle: Honda Civic Type R (2023 · Touring) | 18.16     | 18.27  |
| 3   | `مركبة`        | 5    | vehicle: Ford Mustang (2024 · GT); vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol)); vehicle: Honda Civic Type R (2023 · Touring) | 17.61     | 18.98  |
| 4   | `car`          | 5    | vehicle: Ford Mustang (2024 · GT); vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol)); vehicle: Honda Civic Type R (2023 · Touring) | 17.01     | 17.11  |
| 5   | `BMW`          | 0    | —                                                                                                                                        | 17.17     | 17.40  |
| 6   | `بي ام دبليو`  | 0    | —                                                                                                                                        | 16.06     | 16.35  |
| 7   | `مرسيدس`       | 0    | —                                                                                                                                        | 16.46     | 17.08  |
| 8   | `Mercedes`     | 0    | —                                                                                                                                        | 15.55     | 20.38  |
| 9   | `تويوتا`       | 3    | brand: Toyota (Toyota Motor Corporation); vehicle: Toyota GR86 (2022 · GR86); model: GR86 (Toyota)                                       | 18.53     | 22.92  |
| 10  | `Toyota`       | 3    | brand: Toyota (Toyota Motor Corporation); vehicle: Toyota GR86 (2022 · GR86); model: GR86 (Toyota)                                       | 16.17     | 16.44  |
| 11  | `هيونداي`      | 0    | —                                                                                                                                        | 15.65     | 18.34  |
| 12  | `Hyundai`      | 0    | —                                                                                                                                        | 14.94     | 15.12  |
| 13  | `نيسان`        | 0    | —                                                                                                                                        | 15.57     | 17.87  |
| 14  | `Nissan`       | 0    | —                                                                                                                                        | 15.04     | 15.94  |
| 15  | `شيفروليه`     | 0    | —                                                                                                                                        | 16.30     | 16.60  |
| 16  | `Chevrolet`    | 0    | —                                                                                                                                        | 16.17     | 16.47  |
| 17  | `فتيس`         | 1    | vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol))                                                                                  | 19.96     | 21.65  |
| 18  | `ناقل حركة`    | 1    | vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol))                                                                                  | 21.57     | 22.99  |
| 19  | `transmission` | 1    | vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol))                                                                                  | 20.35     | 23.31  |
| 20  | `قطع غيار`     | 0    | —                                                                                                                                        | 16.75     | 21.28  |

## The same 20 queries on a fixture database

The seeded catalogue holds no BMW, Mercedes-Benz, Hyundai, Nissan or Chevrolet
row and no Arabic name at all, so the rows above cannot show the dictionary
resolving those brands. This table is the same 20 queries against a throwaway
database (`gap_fixture`) built from the same migrations and seed plus **test
fixture rows only** — five brands with their Arabic translation rows, one
Arabic transmission name, two published parts. Nothing of this is in the seed, a
migration or the site; the fixture script is the SQL quoted in the appendix.

| #   | Query          | Rows | Top results                                                                                                                              | Median ms | Max ms |
| --- | -------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------ |
| 1   | `سيارة`        | 5    | vehicle: Ford Mustang (2024 · GT); vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol)); vehicle: Honda Civic Type R (2023 · Touring) | 30.11     | 47.26  |
| 2   | `عربية`        | 5    | vehicle: Ford Mustang (2024 · GT); vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol)); vehicle: Honda Civic Type R (2023 · Touring) | 18.96     | 21.03  |
| 3   | `مركبة`        | 5    | vehicle: Ford Mustang (2024 · GT); vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol)); vehicle: Honda Civic Type R (2023 · Touring) | 16.35     | 18.11  |
| 4   | `car`          | 5    | vehicle: Ford Mustang (2024 · GT); vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol)); vehicle: Honda Civic Type R (2023 · Touring) | 15.15     | 15.53  |
| 5   | `BMW`          | 2    | brand: BMW (BMW AG); model: 3 Series (BMW)                                                                                               | 15.67     | 15.92  |
| 6   | `بي ام دبليو`  | 2    | brand: BMW (BMW AG); model: 3 Series (BMW)                                                                                               | 16.56     | 17.52  |
| 7   | `مرسيدس`       | 2    | brand: Mercedes-Benz (Mercedes-Benz Group AG); model: C-Class (Mercedes-Benz)                                                            | 20.65     | 21.14  |
| 8   | `Mercedes`     | 2    | brand: Mercedes-Benz (Mercedes-Benz Group AG); model: C-Class (Mercedes-Benz)                                                            | 17.36     | 21.33  |
| 9   | `تويوتا`       | 3    | brand: Toyota (Toyota Motor Corporation); vehicle: Toyota GR86 (2022 · GR86); model: GR86 (Toyota)                                       | 18.59     | 25.27  |
| 10  | `Toyota`       | 3    | brand: Toyota (Toyota Motor Corporation); vehicle: Toyota GR86 (2022 · GR86); model: GR86 (Toyota)                                       | 19.91     | 20.35  |
| 11  | `هيونداي`      | 2    | brand: Hyundai (Hyundai Motor Company); model: Elantra (Hyundai)                                                                         | 17.18     | 19.21  |
| 12  | `Hyundai`      | 2    | brand: Hyundai (Hyundai Motor Company); model: Elantra (Hyundai)                                                                         | 15.55     | 16.08  |
| 13  | `نيسان`        | 2    | brand: Nissan (Nissan Motor Co., Ltd.); model: Sunny (Nissan)                                                                            | 16.35     | 19.14  |
| 14  | `Nissan`       | 2    | brand: Nissan (Nissan Motor Co., Ltd.); model: Sunny (Nissan)                                                                            | 15.57     | 16.74  |
| 15  | `شيفروليه`     | 2    | brand: Chevrolet (General Motors); model: Optra (Chevrolet)                                                                              | 17.56     | 20.26  |
| 16  | `Chevrolet`    | 2    | brand: Chevrolet (General Motors); model: Optra (Chevrolet)                                                                              | 16.75     | 17.14  |
| 17  | `فتيس`         | 1    | vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol))                                                                                  | 18.94     | 20.73  |
| 18  | `ناقل حركة`    | 1    | vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol))                                                                                  | 20.96     | 21.53  |
| 19  | `transmission` | 1    | vehicle: Honda CR-V (2024 · LX AWD (1.5L turbo petrol))                                                                                  | 20.77     | 25.62  |
| 20  | `قطع غيار`     | 2    | part: Brake pads (Filters); part: Oil filter (Filters)                                                                                   | 17.49     | 21.68  |

What the two tables show together: every dictionary group the order names
reaches rows — the vehicle words list the catalogue, "تويوتا" and "Toyota"
return the same three rows, "بي ام دبليو" and "BMW" the same two, "فتيس" /
"ناقل حركة" / "transmission" the one car whose transmission is a continuously
variable transmission, and "قطع غيار" the published parts.

## Timing

Local box, PostgreSQL 16.16, the API served by `node dist/main.js` on the same
machine, `GET /search` timed end to end with `fetch` (connection, Nest pipeline,
SQL, serialization). Median across the 20 queries: **17.17 ms**;
slowest median 30.83 ms; slowest single request 47.26 ms. The
budget was 200 ms per query and the worst query used
24% of it.

Why the numbers are flat: the catalogue is small enough that the planner
seq-scans, which is the right plan at 5 vehicles and at 300 models. The trigram
indexes are in place for the growth path; `EXPLAIN` on the seeded database
chooses a sequential scan on each of these tables, and the report says so rather
than claiming an index it does not use.

Measured at the SQL level with `scripts/search/run-queries.ts` (same 20 queries,
one warm-up plus five timed runs each, driver round trip included): slowest
median 14.00 ms and slowest single run 15.54 ms on the seeded catalogue,
21.48 ms and 31.07 ms on the fixture database.

## Checks run locally, and their output

| Check                                                | Result                                                                                                                        |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @gap/api test` (the API job)          | 20 suites, 161 passed, 1 skipped; coverage on `src/search` 100% statements, 91.66% branches, 100% functions, 100% lines       |
| `pnpm test:db` (the Database job)                    | `constraint tests: 87/87 passed (expected 87)`, all eleven migrations applied                                                 |
| `pnpm db:rollback:test`                              | `ROLLBACK TEST PASSED: up, down, up gives an identical schema`                                                                |
| `pnpm --filter @gap/db test:mutations`               | `RESULT: every disabled guard was caught, baseline and restore are 100 percent`                                               |
| `pnpm --filter @gap/db test:seed`                    | all assertions PASS, including "re-running the seed adds nothing (5, 5)"                                                      |
| `pnpm --filter @gap/db test:backup-restore`          | `schema fingerprint identical after restore`, `every table: same row count and same content hash after restore`               |
| `pnpm db:types` then `git diff --exit-code`          | no change: functions and indexes add no column                                                                                |
| `pnpm lint` / `pnpm format:check` / `pnpm typecheck` | clean, all four packages                                                                                                      |
| `pnpm --filter @gap/api openapi`                     | `docs/api/openapi.json` regenerated, +187 lines, nothing else drifted; the contract suite exercises `GET /search` 200 and 400 |

Not run locally, left to CI: the docker compose job (no docker on this box), the
web build, axe/Lighthouse and the admin e2e — the last three are the three that
are red on this branch by the reviewer's instruction and were not touched.

## Decisions and deviations the reviewer should see

1. **Arabic names come from `translations`.** Nothing in the schema constrains
   `entity_type`, so the search reads `brand`, `vehicle_model`, `trim`,
   `transmission` and `product` with `field='name'`, `locale_code='ar'`. That is
   a convention this migration introduces, and it is the only way an Arabic name
   added later becomes findable without a new migration.
2. **`translations.locale_code` is a foreign key to `locales`, and the seed
   inserts no locale row at all** — so today no translation row can exist. The
   integration test inserts `ar` and removes it again; the catalogue itself
   needs that row before Arabic names can be stored. Flagged, not fixed here
   (it is a data task, not WP4's).
3. **A vehicle's document includes its transmission and drivetrain text.** Without
   it the order's فتيس / ناقل حركة / transmission / gearbox group would have
   nothing to read: it is what makes "transmission" return the CR-V, whose
   transmission is named "Continuously Variable Transmission (M-CVT)".
4. **`scope` stays the four values the order names.** Parts appear only under
   `all` and only when the query carries the part concept, because a parts scope
   was not in the order.
5. **No `@Cacheable` on `GET /search`.** A search answer belongs to its query; an
   in-process cache would answer a repeat while the catalogue moved on. The list
   and detail routes keep their cache.
6. **`apps/api/jest.config.cjs`: `testRegex` now also matches `src/**/*.spec.ts`.**
   The order puts `arabic-normalizer.spec.ts` in `src/search/`, and the old
   pattern only ran `test/`. The change widens which files are tests; it does not
   change the coverage gate.
7. **The Down Migration drops the extensions with `CASCADE`.** They are shared
   objects, not objects this migration owns, so anything that started using
   `unaccent` or `pg_trgm` after 0011 goes with them instead of leaving the
   rollback half-done. Every function and index above is dropped first, so on a
   database that holds only this migration there is nothing left to cascade to.
8. **`packages/db/src/test-rollback.ts`: the function fingerprint is ordered by
   name and then by argument types.** `unaccent` ships two overloads, so
   `ORDER BY proname` left them in catalogue order and the same schema produced
   two different fingerprints — the rollback test failed for that reason alone
   once the extension existed. The assertion is unchanged and no stricter or
   looser.
9. **One function per index expression, no helper chain.** The first shape of
   0011 had `search_brand_doc()` calling `search_normalize()`; `pg_dump` records
   no dependency between two function bodies, so `pg_restore` replayed the index
   before `search_normalize` existed and the backup/restore test failed. The
   indexes now call `search_normalize` directly, which is a dependency the dump
   does record.
10. **`search_catalog` reads vehicles and models exactly as `GET /vehicles` does**
    (no `status` filter), so search cannot hide a car the catalogue lists. Parts
    are read only when `status='published'`, since no parts route serves drafts.

## Not done, and why

- **Arabic catalogue names.** The dictionary covers the words the order names;
  the rows themselves are still Latin. WP6's seed is where Arabic names land, and
  the search is already reading the table they land in.
- **A brand query does not list that brand's models.** A model row is matched by
  its own name; the brand's name reaches the vehicles that carry it. Listing
  models under a brand is a catalogue-listing question, not a search one.
- **No pagination beyond `take`.** The order asked for the endpoint, not a page
  cursor; `total` says how many rows matched.

## Appendix — the fixture script

Test-only rows, in a throwaway database (`gap_fixture`), nothing committed to the
seed, a migration or the site. Run it with
`psql -d gap_fixture -v ON_ERROR_STOP=1 -f fixture.sql` after
`pnpm db:migrate:deploy` and `pnpm db:seed`.

```sql
-- WP4 report fixtures. Test-only rows, inserted into a throwaway database
-- (gap_fixture) so the report can show the Arabic dictionary resolving on rows
-- that the seeded catalogue does not carry. Nothing here is committed to the
-- seed, to a migration or to the site.
INSERT INTO locales (code, name, direction) VALUES ('ar', 'العربية', 'rtl')
  ON CONFLICT (code) DO NOTHING;

INSERT INTO manufacturers (id, name, slug) VALUES
  ('11111111-1111-4111-8111-000000000001', 'BMW AG', 'fixture-bmw-ag'),
  ('11111111-1111-4111-8111-000000000002', 'Mercedes-Benz Group AG', 'fixture-mercedes-group'),
  ('11111111-1111-4111-8111-000000000003', 'Hyundai Motor Company', 'fixture-hyundai-motor'),
  ('11111111-1111-4111-8111-000000000004', 'Nissan Motor Co., Ltd.', 'fixture-nissan-motor'),
  ('11111111-1111-4111-8111-000000000005', 'General Motors', 'fixture-general-motors');

INSERT INTO brands (id, manufacturer_id, name, slug) VALUES
  ('22222222-2222-4222-8222-000000000001', '11111111-1111-4111-8111-000000000001', 'BMW', 'fixture-bmw'),
  ('22222222-2222-4222-8222-000000000002', '11111111-1111-4111-8111-000000000002', 'Mercedes-Benz', 'fixture-mercedes-benz'),
  ('22222222-2222-4222-8222-000000000003', '11111111-1111-4111-8111-000000000003', 'Hyundai', 'fixture-hyundai'),
  ('22222222-2222-4222-8222-000000000004', '11111111-1111-4111-8111-000000000004', 'Nissan', 'fixture-nissan'),
  ('22222222-2222-4222-8222-000000000005', '11111111-1111-4111-8111-000000000005', 'Chevrolet', 'fixture-chevrolet');

INSERT INTO vehicle_models (id, brand_id, name, slug, body_style, status) VALUES
  ('33333333-3333-4333-8333-000000000001', '22222222-2222-4222-8222-000000000001', '3 Series', 'fixture-bmw-3-series', 'sedan', 'published'),
  ('33333333-3333-4333-8333-000000000002', '22222222-2222-4222-8222-000000000002', 'C-Class', 'fixture-mercedes-c-class', 'sedan', 'published'),
  ('33333333-3333-4333-8333-000000000003', '22222222-2222-4222-8222-000000000003', 'Elantra', 'fixture-hyundai-elantra', 'sedan', 'published'),
  ('33333333-3333-4333-8333-000000000004', '22222222-2222-4222-8222-000000000004', 'Sunny', 'fixture-nissan-sunny', 'sedan', 'published'),
  ('33333333-3333-4333-8333-000000000005', '22222222-2222-4222-8222-000000000005', 'Optra', 'fixture-chevrolet-optra', 'sedan', 'published');

-- The Arabic names the dictionary maps, as translation rows.
INSERT INTO translations (entity_type, entity_id, field, locale_code, value) VALUES
  ('brand', '22222222-2222-4222-8222-000000000001', 'name', 'ar', 'بي إم دبليو'),
  ('brand', '22222222-2222-4222-8222-000000000002', 'name', 'ar', 'مرسيدس بنز'),
  ('brand', '22222222-2222-4222-8222-000000000003', 'name', 'ar', 'هيونداي'),
  ('brand', '22222222-2222-4222-8222-000000000004', 'name', 'ar', 'نيسان'),
  ('brand', '22222222-2222-4222-8222-000000000005', 'name', 'ar', 'شيفروليه');

-- One Arabic transmission name, so "ناقل حركة" has something to read.
UPDATE transmissions SET name = name || ' (ناقل حركة أوتوماتيك)' WHERE code = 'M-CVT';

-- One published part, so the parts group has a row to find.
INSERT INTO product_brands (id, name, slug)
  VALUES ('44444444-4444-4444-8444-000000000001', 'Bosch', 'fixture-bosch');
INSERT INTO product_categories (id, code, name)
  VALUES ('55555555-5555-4555-8555-000000000001', 'fixture-filters', 'Filters');
INSERT INTO products (id, product_brand_id, category_id, sku, name, slug, status) VALUES
  ('66666666-6666-4666-8666-000000000001', '44444444-4444-4444-8444-000000000001',
   '55555555-5555-4555-8555-000000000001', 'FIXTURE-SKU-1', 'Oil filter', 'fixture-oil-filter', 'published'),
  ('66666666-6666-4666-8666-000000000002', '44444444-4444-4444-8444-000000000001',
   '55555555-5555-4555-8555-000000000001', 'FIXTURE-SKU-2', 'Brake pads', 'fixture-brake-pads', 'published');
INSERT INTO translations (entity_type, entity_id, field, locale_code, value) VALUES
  ('product', '66666666-6666-4666-8666-000000000001', 'name', 'ar', 'فلتر زيت'),
  ('product', '66666666-6666-4666-8666-000000000002', 'name', 'ar', 'تيل فرامل');
```
