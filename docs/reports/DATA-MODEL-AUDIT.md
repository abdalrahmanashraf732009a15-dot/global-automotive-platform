# Data-model audit (phase 2)

Baseline `8525b8b`. Scope: every migration, schema file, DTO, validator, seed file and API response that touches
manufacturer, brand, model, year, trim, spec, engine, transmission, drivetrain, market or missing-value state, plus
the Wave 1 PRs (#41, #45, #51) and the two competing dataset-vocabulary PRs (#40, #53).

Field-by-field mapping: [DATA-DICTIONARY.md](DATA-DICTIONARY.md).

Nothing in this report is a guess dressed as a fact. Where I could not decide something without an architectural or
owner decision, it says so and stops.

---

## 1. There are two vehicle models in this repository and they share no row

|             | Canonical dataset                                                       | Postgres catalogue                           |
| ----------- | ----------------------------------------------------------------------- | -------------------------------------------- |
| Files       | `data/vehicles/<make>/<model>.json`, 29 models, 76 rows                 | `packages/db/migrations/0001..0005`          |
| Filled from | fetched official pages by `tools/dataset/collect.py`                    | `packages/db/seed/vehicles.json`, **5 cars** |
| Read by     | `tools/dataset/*` gates, `apps/web/src/lib/completeness.ts` (from disk) | `apps/api/src/vehicles/*`, then the web      |
| Markets     | Saudi Arabia, Egypt, Middle East, Germany                               | US and EU only                               |
| Cars        | Camry, Corolla, Patrol, Tiggo 7 Pro, …                                  | GR86, Civic Type R, MX-5, Mustang, CR-V      |
| Overlap     | **zero**                                                                | **zero**                                     |

Evidence: `grep -rn "data/vehicles\|data/export" apps packages` returns only `apps/web/src/lib/completeness.ts`.
No loader, migration, seed step or API path connects the curated dataset to the database. The site therefore serves
five US/EU cars that no curator has ever audited, and the 29 curated models never reach a page.

The join that exists is cosmetic and mostly dead: `apps/web/src/app/[locale]/cars/page.tsx:40` builds a
`completeness` map from the dataset keyed by `make|model` (lowercased) and passes it to `CarsBrowser.tsx:59`,
which looks each API row up in it. Because the two universes do not overlap, that lookup misses for **every** row
on the page today.

**This is the single largest structural finding of the sprint.** It is an architecture decision, not a bug fix:
either the database is fed from the canonical dataset (a loader plus the model changes in §2), or the dataset is
declared the product and the database is retired as the vehicle source. I did not choose between them.

## 2. The Postgres model cannot store the dataset's thin rows without inventing components

`vehicle_configurations` (`0001_baseline_v1.3.1.sql:282-289`) requires `trim_id`, `engine_configuration_id`,
`transmission_id` and `drivetrain_id` — all `NOT NULL` — and `generations.code` (`:190-193`) is `NOT NULL` too.

The dataset rows are deliberately incomplete: **minimum 4 of 34 fields, median 17**. Two examples straight from the
open PRs: #45/#51 state that generation codes stay null on all three rows because G20, W167 and B10 are not printed
in any document that was read; and a row with 10 of 34 fields has no transmission or drivetrain to point at.

So importing today's dataset would require creating a `transmissions` row, a `drivetrains` row, a
`generations.code` and probably an `engines.engine_code` (`NOT NULL`) for facts the source never published. That is
fabrication at the schema boundary — the exact thing the project's own data rule forbids, enforced by a constraint
instead of by a careless human.

The repository already contains the model that would work: `vehicle_specifications` (`:329-339`) is a
`(vehicle_configuration_id, definition_id, value_number, value_text)` table with a `verification_status`. A
fact-per-row model can express "this row carries 10 facts and nothing else". The blocker is that the _configuration_
it hangs off is mandatory.

**Decision needed (architecture):** relax the four component FKs to nullable and add an explicit state column, or
move vehicle facts onto `vehicle_specifications` and treat a configuration as an optional grouping. Either way the
decision changes migrations, the seed and every API response, so it is not mine to take at 01:00.

## 3. Field-level disagreements between the dataset and the database

Each of these is a place where the curated dataset records something the schema cannot hold, so an import would
silently downgrade it.

| #   | Dataset                                                                                                                                                  | Database                                                            | Consequence                                                             |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| D1  | `width_body_mm` **and** `width_with_mirrors_mm` (`common.py` docstring: "two columns each meant several different measurements … now separate fields")   | one `dimensions.width_mm` (`0001:300`)                              | the distinction the dataset was rebuilt to make is lost on import       |
| D2  | `power_hp`, `power_ps`, `power_basis` (engine vs combined)                                                                                               | `engine_configurations.power_hp`, `power_kw`; no PS, no basis       | a printed PS figure becomes an hp figure and the basis disappears       |
| D3  | `torque_nm`, `torque_basis`, `torque_front_nm`, `torque_rear_nm`                                                                                         | one `torque_nm`                                                     | axle torque (hybrid/AWD) has nowhere to go; front and rear collapse     |
| D4  | `body_style` per **variant**                                                                                                                             | `vehicle_models.body_style` per **model**                           | a saloon + touring model cannot be stored correctly                     |
| D5  | `price_min`, `price_max`, `price_currency`, plus `model_fields` with trim-level evidence                                                                 | no vehicle price column at all                                      | all price work in the dataset evaporates on import                      |
| D6  | `seats`, `boot_capacity_l`, `fuel_consumption_km_per_l`, `acceleration_0_100_kph_s`, `top_speed_kph`                                                     | no columns (only `cargo_volume_l`, `curb_weight_kg`, `fuel_tank_l`) | five sourced facts per row have no destination                          |
| D7  | `market` free text, including prose: `Middle East (Arabia)` (chevrolet/tahoe), `Middle East` (Audi Q5 in #51), `Germany (recorded exception)` (#41 text) | `markets.code varchar(10) UNIQUE`                                   | no deterministic mapping; a provenance note travels inside a data field |
| D8  | `generation.code` deliberately left null when no document prints it                                                                                      | `generations.code NOT NULL`                                         | forces a fabricated code                                                |
| D9  | `engine_description` = the printed sentence                                                                                                              | `engines.name` free text                                            | the evidence sentence has no home; `engines.engine_code` is `NOT NULL`  |

## 4. The five missing-value states, and where each one actually lives

| State            | Meaning                                                        | Today                                                  |
| ---------------- | -------------------------------------------------------------- | ------------------------------------------------------ |
| `value`          | read from a page, with URL, date and the printed evidence line | dataset + Postgres column                              |
| `unavailable`    | the page does not publish it                                   | dataset `unavailable[]`; **no Postgres equivalent**    |
| `not_recorded`   | nobody has read it yet                                         | **only in PR #53**; nowhere in the database or the API |
| `unknown`        | a figure exists but its true value is not established          | **nowhere**                                            |
| `not_applicable` | the field cannot apply (e.g. displacement on a BEV)            | **nowhere**                                            |
| `null`           | SQL NULL, into which all of the above collapse                 | every nullable column and every `                      | null` DTO field |

`tools/dataset/common.py:124` defines `unavailable` as `[f for f in FIELDS if f not in self.fields]` — every absent
field, whatever the reason. `tools/dataset/export.py:48` and `:146` then tell every consumer, in the CSV header
comment and in the generated coverage document, that **"a blank cell means the source page does not publish that
value"**. On main that statement is false for 75 of 76 rows, because those rows predate three schema fields
(`electrification`, `drivetrain_code`, `transmission_code`) that nobody has read for them.

That is not a cosmetic wording problem. It is the export making a factual claim about a manufacturer's page that
nobody checked, in a project whose first rule is that every claim has a source.

**Recommendation, and the reason #53 must land before any other data PR:** keep `unavailable` for "the page does not
publish it", add `not_recorded` for "not read yet", require the two to be disjoint and to account for every absent
field. That is exactly #53. #40 does the opposite: it writes the three never-read fields into `unavailable` on 75
rows, which asserts 225 unchecked facts about 28 manufacturers' pages.

I would also add `unknown` and `not_applicable` as first-class states in the same change, because the moment a
second source contradicts a first (which the Wave 1 hold-back process expects), "unknown" is the honest answer and
there is currently no way to write it. That is an addition to #53, not a change to its meaning.

## 5. Wave 1 data: what #41, #45 and #51 actually contain

Measured by reading each PR's tree, not its description.

| PR  | Rows added | Cars                                                                              | Market                             | Fields / unavailable | Union = 34 schema fields |
| --- | ---------- | --------------------------------------------------------------------------------- | ---------------------------------- | -------------------- | ------------------------ |
| #41 | 3          | Audi A6 Sedan TFSI quattro 200 kW S tronic; BMW X6 M50i; Mercedes-Benz C 180 MY26 | Germany / Saudi Arabia / Egypt     | 17/17, 11/23, 22/12  | yes, all three           |
| #51 | 3          | Audi Q5; BMW 3 Series 320i; Mercedes-Benz GLE 450 4MATIC MY26                     | Middle East / Saudi Arabia / Egypt | 13/21, 10/24, 22/12  | yes, all three           |
| #45 | 6          | the union of the two above                                                        | —                                  | —                    | yes, all six             |

- **No row appears twice across #41 and #51.** They are six different cars.
- **#45 is the union of #41 and #51**, on an older base. It adds nothing that the two others do not, which is why #51
  supersedes it.
- **No row in any of the three uses `not_recorded`** (they predate #53), and none of them overlaps a make already on
  main, so there is no duplicate-car risk against the existing 29 models.
- Every row carries its own `source_url`, `retrieved_at` and evidence per field; the authoritative source per row is
  the single official page cited in that row's cells. I found no row where two different sources are mixed without
  saying so.
- **Duplicates:** none by content. **Name collisions:** none (all six names are distinct).

## 6. Row identity is not stable, and the exports cannot tell rows apart

- 76 variant rows, **29 of them named `MODEL-LEVEL`** — a page that prints no per-trim table.
- 65 distinct `(make, model, market, variant name)` keys for 76 rows: **11 rows collide on name**.
- **8 model files hold more than one `MODEL-LEVEL` row** (l200 ×2, montero-sport ×3, corolla ×3, fortuner ×2,
  land-cruiser-300 ×2, land-cruiser-70-pickup ×2, land-cruiser-prado ×3, rav4 ×2).
- The rows are genuinely different spec blocks (different field sets), so they are not duplicate data — but
  `data/export/dataset-variants.csv` and `dataset-fields.csv` carry no row id. Any consumer keyed on the variant name
  collapses two or three distinct spec blocks into one.

**Recommendation (additive, safe, needs a data decision):** give every row a stable `row_id` derived from
`(make, model, market, source_url, hash(sorted field values))` and emit it in both CSVs and in `dataset.json`.
It changes no fact, it makes the existing rows addressable, and it is the precondition for any database loader.

## 7. Backend and frontend disagree about the same car

- `VehicleDetail.transmission` is declared nullable in the DTO (`vehicle.types.ts:33`), but the query uses
  `JOIN transmissions` (`vehicles.service.ts:130`) and the same for drivetrains (`:131`). The contract promises a
  value that may be missing; the SQL guarantees it can never be. If the FK were ever relaxed (§2), the inner join
  would silently drop whole cars from `GET /vehicles/:id` instead of returning a null.
- `dimensions` is returned as `null` when every dimension column is null (`vehicles.service.ts:157-181`). That
  collapses "no dimensions row at all" with "a row that exists and prints nothing" — two different facts.
- `bodyStyle: string | null` is the only field in `VehicleSummary` that admits a missing value; every other missing
  number is just `null` with no reason attached, so the UI cannot say "the page does not publish this" versus "we
  have not read it".

## 8. What I verified, and how

| Check                                             | Result                                                             |
| ------------------------------------------------- | ------------------------------------------------------------------ |
| Two universes, no loader                          | **PASS** (grep over `apps`, `packages`, `tools`; seed source read) |
| Wave 1 row accounting (union = 34, no duplicates) | **PASS** (script over `git show <ref>:<file>` for #41, #45, #51)   |
| Name collisions and MODEL-LEVEL rows              | **PASS** (script over 76 rows)                                     |
| Field-to-column mapping                           | **PASS** (read all five migrations)                                |
| `verify.py` failing on main                       | **PASS** (executed; it aborts at the first file)                   |
| `quality.py` (new) finding classes                | **PASS** (executed; 11 findings, see phase 3)                      |
| Migrations applying to a real database            | **NOT RUN** — no PostgreSQL server on this machine                 |
| Seed idempotency against a real database          | **NOT RUN** — same reason                                          |

## 9. The three decisions this audit hands back

1. **Which vehicle universe is the product** — the curated dataset or the Postgres catalogue (§1). Everything else
   waits on this.
2. **How a thin row is stored** — nullable component FKs, or facts moved onto `vehicle_specifications` (§2).
3. **The missing-value vocabulary** — #53 as written, or #53 plus `unknown` and `not_applicable` (§4).

I recommend, in order: land #53 as written (it is correct and unblocks every data PR), add `row_id` (§6) because it is
additive and harmless, and leave 1 and 2 to the owner and the reviewer, because both change migrations and API
contracts.
