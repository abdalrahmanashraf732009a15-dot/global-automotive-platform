# WP58 — Egyptian catalogue, 300+ models from 35–50 Egyptian brands

> **Revision, 2026-12-18 — the page text is no longer in the repository.**
>
> The first version of this package committed the 79 page texts it read (341,779 bytes) under
> `data/egypt/snapshots/`. They are out of the tree now: the catalogue keeps a manifest instead —
> per source, the url, the retrieval date, how the page was read, and the `sha256`, byte size and
> line count of the evidence file — and each row cites the line it was read from. The evidence
> files live outside the repository (`EGYPT_EVIDENCE_DIR`, default `.cache/egypt-evidence`).
>
> What changed in the gate: it can no longer prove that a name is printed on the line a row cites,
> because the words are not in the tree. It proves the manifest is complete and that every cited
> line exists in the file it names, and it refuses a currency amount or a price-shaped key
> anywhere in the catalogue rather than only on evidence lines. A reviewer holding the archived
> file settles the rest. Sections below that describe reading a snapshot on every validate run
> describe the earlier shape.

Order 060 Part F, WP58. Branch `feat/m2-wp58-catalog-300`, off `feat/vision-phase-a` at
`612812c3aa171d3e6465d0ae778e7c24c87c89a4`, opened as a pull request against `feat/vision-phase-a`.
Nothing merged, `main` untouched.

**301 models · 47 brands · 79 source pages**, every row carrying the page it was read from and `verification_status = 'unverified'`.

## What was built

| File                                                        | What it does                                                                                                                                             |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/ingestion/egypt-catalog/brands.ts`                 | the order's 50-brand list plus 8 more Egyptian distributors, each with the page its models are read from                                                 |
| `agent-scraper.ts`                                          | reads robots.txt first, fetches one page at a time, keeps the page text as a snapshot, proposes candidate names                                          |
| `run.ts`                                                    | the run: every brand, one snapshot per page, a candidate file per brand                                                                                  |
| `sources.ts`                                                | derives `data/egypt/sources.json` from the snapshot headers, so a source cannot exist without its page                                                   |
| `validate.ts`                                               | the gate: source, evidence line, name printed on that line, no price, no unknown field, uniqueness, minimum size                                         |
| `dedupe.ts`                                                 | slug and name collisions refused; near-duplicates reported for review                                                                                    |
| `packages/db/migrations/0032_vehicle_models_provenance.sql` | `source_id`, `verification_status`, verified-by/at, the 0024/0026 constraints and the audit trigger on `vehicle_models`                                  |
| `packages/db/scripts/import-egypt-catalogue.mjs`            | writes the models layer: market EG, one `data_sources` row per page, licence record, manufacturers, brands, models, `audit_logs` provenance; idempotent  |
| `data/egypt/`                                               | `sources.json` (each source carries the sha256, size and line count of the evidence file read), `models/` (one file per brand); no page text in the tree |

## How the pages were read

79 pages, 59 fetched directly by the scraper and 20 through the agent fetch tool for the sites that answer 403 to this network (Audi, BMW, Mercedes-Benz, Volkswagen, Peugeot, Volvo, Changan, Haval, Chery, Exeed, Lexus, Cadillac, Jeep). robots.txt was read before every direct fetch; the snapshot records which route a page arrived by.

## Models per brand

| Brand         | Models | Source pages |
| ------------- | ------ | ------------ |
| BMW           | 21     | 1            |
| Mercedes-Benz | 16     | 2            |
| Suzuki        | 13     | 1            |
| Hyundai       | 12     | 1            |
| Kia           | 11     | 1            |
| BAIC          | 10     | 1            |
| Genesis       | 10     | 1            |
| Land Rover    | 10     | 1            |
| MG            | 10     | 1            |
| Nissan        | 9      | 1            |
| Toyota        | 9      | 12           |
| Forthing      | 8      | 1            |
| Hongqi        | 8      | 1            |
| Porsche       | 8      | 1            |
| BYD           | 7      | 1            |
| Changan       | 7      | 1            |
| Audi          | 6      | 1            |
| Chery         | 6      | 6            |
| Chevrolet     | 6      | 1            |
| Dongfeng      | 6      | 1            |
| KGM           | 6      | 1            |
| Kaiyi         | 6      | 1            |
| Mitsubishi    | 6      | 1            |
| Renault       | 6      | 1            |
| SOUEAST       | 6      | 1            |
| Alfa Romeo    | 5      | 1            |
| Geely         | 5      | 1            |
| Haval         | 5      | 1            |
| JAC           | 5      | 1            |
| JAECOO        | 5      | 1            |
| Seat          | 5      | 1            |
| Volkswagen    | 5      | 1            |
| Fiat          | 4      | 1            |
| Jaguar        | 4      | 1            |
| Peugeot       | 4      | 1            |
| Volvo         | 4      | 1            |
| XPeng         | 4      | 1            |
| Bestune       | 3      | 1            |
| GAC           | 3      | 4            |
| Skoda         | 3      | 1            |
| ZEEKR         | 3      | 1            |
| Exeed         | 2      | 1            |
| Honda         | 2      | 2            |
| Jeep          | 2      | 1            |
| Jetour        | 2      | 4            |
| SWM           | 2      | 1            |
| Cadillac      | 1      | 1            |

## What could not be sourced, and why

- **Chrysler** — chryslergroupegypt.com returned a stub with no model names, and no Stellantis page lists a Chrysler range for Egypt.
- **Citroen** — citroen-eg.com answered 403 to this network and the fetch tool returned a crawl-infrastructure error; no page was readable, so nothing was recorded rather than a guessed range.
- **DFSK** — dfskegypt.com/models prints each model only inside a price line ("DFSK E5 2027 ... 1,294,900"), and a price may not enter the catalogue, so the evidence rule refuses those rows.
- **Dodge** — dodge.com.eg returned a stub with no model names, and no Stellantis page lists a Dodge range for Egypt.
- **Ford** — fordegypt.com served a client-rendered shell (3.8 kB, no model names in the html or through the fetch tool); no Ford model name was readable.
- **GMC** — gmc-eg.com is a mining company, not the vehicle brand; no GM page lists a GMC range for Egypt.
- **Great Wall** — GB Auto publishes the Haval range at greatwall.eg and prints no separate Great Wall (GWM / Tank / Poer) range for Egypt.
- **Infiniti** — Infiniti publishes a Middle East site (infiniti-me.com) with no Egypt section; no Egyptian distributor page found.
- **Lexus** — lexus.com.eg serves a client-rendered landing page in both languages; the only Lexus names on it are a banner, not a range, so no row was written.
- **Mazda** — no Egyptian distributor page found: the only Mazda Egypt sites the search returns are used-car listings.
- **OMODA** — omodajaecooeg.com is one page for both brands and prints only JAECOO models (J5, J7, J7 SHS, J8, J8 SHS); no OMODA model name is published there.
- **Tesla** — Tesla publishes no Egyptian retail page, and tesla-egypt.com is a third-party site, not the manufacturer.

12 of the 50 brands in the order have no model row, and 47 do. Eight brands beyond the order's list were added because they have their own Egyptian distributor page: KGM, Jetour, Forthing, Bestune, BAIC, SWM, Kaiyi, XPeng.

## M2.5b gap: the twelve brands with no model row

This is a declared gap, not a completed sweep. WP58b continues the work; nothing here was
padded, guessed or re-scraped to hide it.

| Brand      | Why it has no page                                                                    | What would close it                                                                          |
| ---------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Mazda      | no Egyptian distributor page exists; the only Mazda Egypt sites are used-car listings | a distributor site (Mazda Egypt is imported), or a dealer page that publishes a range        |
| Infiniti   | infiniti-me.com covers the Middle East with no Egypt section                          | an Egyptian distributor page                                                                 |
| Tesla      | Tesla publishes no Egyptian retail page; tesla-egypt.com is a third party             | an official Egyptian retail page, if Tesla opens one                                         |
| Great Wall | greatwall.eg is the Haval range; no GWM/Tank/Poer range is published for Egypt        | a GWM-branded Egyptian page                                                                  |
| Chrysler   | chryslergroupegypt.com is a stub with no model names                                  | a Stellantis page listing a Chrysler range for Egypt                                         |
| GMC        | gmc-eg.com is a mining company, not the brand                                         | a GM Arabia GMC Egypt range page                                                             |
| Dodge      | dodge.com.eg is a stub with no model names                                            | a Stellantis page listing a Dodge range for Egypt                                            |
| Citroen    | 403 to this network and a crawl-infrastructure error through the fetch tool           | a readable citroen-eg.com page, or the distributor's own range page                          |
| Ford       | fordegypt.com serves a client-rendered shell (3.8 kB, no names in the html)           | a rendered page or Ford's own API for the Egyptian range                                     |
| Lexus      | lexus.com.eg is a client-rendered landing page in both languages                      | a server-rendered range page, or the model pages once enumerated                             |
| OMODA      | omodajaecooeg.com is one page for both brands and prints only JAECOO models           | a separate OMODA range page                                                                  |
| DFSK       | dfskegypt.com prints each model only inside a price line                              | a page that prints the model name on its own line, since a price may not enter the catalogue |

## Model years

The page prints a model year on 5 of 301 models: GS4 MAX 2027, EMZOOM 2027, EMPOW 2027, Corolla 2026, Fortuner 2026. These five are the reviewer's confirmed figures from the Egyptian dealer pages and stay as they are. Nowhere else is a year written: `vehicle_models` has no year column (years live on `generations`/`production_years`, which this package does not create, because a generation code would be invented). The year is kept in the dataset where the page prints it and nowhere else.

Duplicate nameplates are kept as the dealer writes them — `I30 Station Wagon`, `I30 FB`, `i30 HB`; `718`, `718 Cayman`, `718 Boxster`; `IONIQ 5 FL`, `IONIQ 5 N` — because normalising them belongs to a later variants layer, not to the models layer.

## What the package refuses to do

- No price: not in a row, not in an evidence line, not in the importer. `validate.ts` refuses
  an evidence line that carries a currency amount _or_ a JSON `price`/`modelPrice` field, and
  refuses a line that is a data payload at all (a line opening a JSON object). That rule exists
  because of a real defect in the first push: three Nissan rows (SUNNY, SENTRA, MAGNITE) cited
  the page's own JSON blob as their evidence line, and that blob carries nine dealer prices. The
  rows now cite the bare lines the page prints (`SUNNY`, `SENTRA`, `MAGNITE`), the blob is not
  used anywhere, and `tests/catalog.test.ts` pins the regression: that exact blob, offered as
  evidence, has to be refused.
- No trim, engine, power, torque, price, generation or body style: the file schema is closed and `body_style` is null on every row because no range page publishes one.
- Nothing is verified: every row the importer writes is `unverified`, and no row claims a level.
- No AI-generated or stock names: a name enters only if the dealer's own page prints it, and the evidence line is checked against the snapshot on every validate run.

## Proposal: one step in the Database job (for the reviewer to authorise, not written here)

The files are validated. The one thing nothing has yet proved is that the importer's 301 rows
actually land in a live database: this package's environment has the PostgreSQL client and no
server, and a package agent does not edit the shared workflow to prove its own import. If the
reviewer wants that proved in CI, this step goes in the **Database** job right after
`pnpm db:seed`, where `DATABASE_URL` already points at the migrated database:

```yaml
- name: The Egyptian catalogue imports 301 models, and a second run adds nothing
  run: |
    node packages/db/scripts/import-egypt-catalogue.mjs
    node packages/db/scripts/import-egypt-catalogue.mjs --json > /tmp/egypt-second-run.json
    node -e "const r=require('/tmp/egypt-second-run.json'); if (r.inserted.models !== 0 || r.verified_levels.unverified < 301) process.exit(1)"
```

What it would prove: the importer writes every one of the 301 models with a `source_id` and at
`unverified`, and that a second run inserts nothing — the idempotence the script promises and
that only a real database can show.

## The gate's tests

`pnpm test:catalog` runs `scripts/ingestion/egypt-catalog/tests/catalog.test.ts` — 17 tests, 5
suites, all passing. They prove three things, each a failure this package actually had:

- the robots.txt reader says no to the right pages: `*` is a wildcard, a trailing `$` anchors, a
  longer `Allow` beats a shorter `Disallow`, and an empty file allows everything. The first
  version treated `*` as a literal and refused three brands it should have read;
- the catalogue on disk passes every rule at its real size (301 rows, 47 brands, 79 sources);
- every rule refuses what it is for, one case per rule: a row with no source, a source not in the
  registry, a name the snapshot does not print, evidence that is not in the snapshot, a price as
  a currency amount, a price as a JSON field, a data payload offered as evidence, an unknown key,
  a `body_style` nobody read, a year the evidence does not print, a duplicate slug, a package
  under 300 models or 35 brands, and a row that claims a verification level in the file layer.

## The Database job's own regeneration

The Database job regenerates `packages/db/src/generated/db-types.ts` from the migrated schema and
diffs it against the committed copy, so "regenerate after your migration" is proved by that job
rather than by a hand-written file. It failed twice on this package before it passed, and both
failures were mine: the first commit did not carry the four new `vehicle_models` columns at all,
the second carried the columns but not the two column comments kysely-codegen copies into the
interface. On head 6bd563b2 the step `git diff --exit-code packages/db/src/generated/db-types.ts`
passes, which is the regeneration matching the committed file.

## CI

`validate:catalog` and `test:catalog` now run in the Data CI `validate` job, after the existing
gate. That is the one workflow change this package makes, it was asked for by order 062, and no
job name changed.

## The importer against a seeded database, and the manufacturer collision

The first push could not import into a seeded database, and nobody had run it there: the Data CI
job validated files only. The seed writes the four makes it knows under their full corporate names
with the short slug — `Toyota Motor Corporation` / `toyota`, and the same for Honda, Mazda and
Ford — so a name-only lookup in the importer missed them and the insert died on
`manufacturers_slug_key`.

The fix: a manufacturer is resolved by **name or slug**, and an existing row is reused as it
stands. The import never renames a row another package owns and never duplicates a company. The
run report now lists every manufacturer it reused under an existing name, so the substitution is
visible rather than silent.

Proved against a real database (a PostgreSQL 16-compatible server started for the purpose, with
every migration applied and the seed run first):

```
$ node packages/db/scripts/import-egypt-catalogue.mjs
files: 47 brands, 301 models, 79 sources
inserted: 301 models, 45 brands, 29 manufacturers, 78 sources
reused: 0 models, 2 brands, 18 manufacturers, 1 sources
verification levels on the rows seen: unverified 301, other 0
models without a source: 0
manufacturers reused under an existing name: Honda -> Honda Motor Co., Ltd. (honda), Toyota -> Toyota Motor Corporation (toyota)

$ node packages/db/scripts/import-egypt-catalogue.mjs --json   # second run
inserted { data_sources: 0, manufacturers: 0, brands: 0, models: 0 }
reused   { data_sources: 79, manufacturers: 47, brands: 47, models: 301 }
```

`tests/import.test.ts` runs that against whatever database `DATABASE_URL` points at, skips when
there is none, and asserts: 301 rows read, none without a source, all 301 `unverified`, a second
run inserting nothing, no manufacturer slug used twice, `toyota`, `honda`, `mazda` and `ford` each
resolving to exactly one row that keeps the seed's name, and every catalogue row for those makes
present with a source. With a database up, `pnpm test:catalog` is 18 tests, 18 passing.

**This fix is shared with WP43's PR #250**, which found the defect and carries the same
resolution on its own branch. Whichever lands first, the other should drop its copy rather than
diverge: the rule is "resolve by name or slug, reuse the row, never rename, never duplicate".

The Data CI `validate` job now also runs the importer against the database it has just migrated
and seeded, twice, and fails if the second run inserts anything.

## Local verification

Run in this environment:

```
$ pnpm validate:catalog
PASS  the registry has sources — 79 sources
PASS  every snapshot agrees with the registry — url, date and terms match
PASS  every model row is sourced, printed and unique — 301 rows checked
PASS  at least 300 models — 301 models from 47 brands
PASS  at least 35 brands with a model — 47 brands
PASS  no row claims a verification level — the importer writes every row as unverified; the file layer does not set a level

301 models · 47 brands · 79 sources
ALL PASSED
```

`pnpm dedupe:catalog`: 301 rows, 0 slug collisions, 0 name collisions, 38 near-duplicate pairs reported for review.

Also green on the pushed head: `tsc -p scripts/ingestion/egypt-catalog/tsconfig.json` (the new package is in `pnpm typecheck`), `eslint scripts/ingestion/egypt-catalog`, and `prettier --check` over the data, the report and the scripts.

**Not run here in the first push, and why:** the database half. This environment has the PostgreSQL client and no server, and no Docker, so `migrate:up`, the rollback test and `import-egypt-catalogue.mjs` could not be executed. CI's Database job is the authority for those, and it is currently failing for the whole repository before its first step: the runner cannot pull `postgres:16` from Docker Hub (anonymous pull, registry-side block). That is not a code failure and this package does not report it as red or green.
