# Order 056 / WP41 — scaling the vehicle catalogue

Branch `feat/m2-wp41-scale`, PR against `feat/vision-phase-a`. Data only: no migration, no schema
change, no database write. Every row this wave writes is `unverified` and names the source it came
from.

## What was reached, against what was asked

| Level                    | Target |    Reached | Where it lives                                             |
| ------------------------ | -----: | ---------: | ---------------------------------------------------------- |
| Manufacturers            |     50 |     **59** | `data/scale/brands.json` → `brands[].manufacturer`         |
| Brands                   |     50 |     **59** | `data/scale/brands.json` → `brands[]`                      |
| `vehicle_models`         |    500 |    **510** | `data/vehicles/<brand>/<model>.json`, one file each        |
| `vehicle_configurations` |  2,000 |  **2,361** | the `variants[]` of those files (1–8 per model, mean 4.63) |
| `vehicle_specifications` | 4,000+ | **18,511** | the field values inside those configurations               |

None of these numbers was chosen. The selection rule is "every make both sources carry, for model
years 2019 and later", and the counts are what the sources hold. Nothing was padded and nothing was
capped to fit a target; the only cap is 8 configurations per model, so one truck with forty
certified configurations does not dwarf the catalogue.

Every row carries a `source_id` (`epa-fueleconomy-vehicles`) and `verification_status: "unverified"`,
on the model record (`provenance.source_id`, `provenance.verification_status`) and on every
configuration row (`source_id`, `verification_status`). Every value carries its source url, the
retrieval date and an evidence line naming the EPA record it was read from.

## The two sources, and their terms

| Key                                      | Dataset                                              | Publisher                                             | Terms                               | Retrieved  |
| ---------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------- | ----------------------------------- | ---------- |
| `epa-fueleconomy-vehicles`               | `vehicles.csv` (one row per certified configuration) | U.S. Department of Energy / U.S. EPA, fueleconomy.gov | public domain, U.S. Government work | 2026-12-16 |
| `nhtsa-vpic-makes` / `nhtsa-vpic-models` | `GetAllMakes`, `GetModelsForMakeId`                  | NHTSA vPIC                                            | public domain, U.S. Government data | 2026-12-16 |

Both are downloaded once into `data/scale/raw/` and committed, so every later step is offline and
reproducible and a reviewer can check any value against the row it came from:

- `data/scale/raw/epa-vehicles.jsonl` — 11,130 rows, reduced to the twelve columns this wave reads,
  each keeping its EPA record id;
- `data/scale/raw/vpic-makes.json` — all 12,484 makes vPIC publishes;
- `data/scale/raw/vpic-models.json` — the 2,090 model names vPIC publishes for the 60 makes used.

fueleconomy.gov answered this network with a maintenance page and a 503 on the retrieval date, so the
file was read from the Internet Archive snapshot of 2026-11-29 of the same URL. That is recorded in
the source record (`note`) and repeated here rather than passed off as a direct fetch.

## Source breakdown per level

| Level                  | Primary source                                                                                 | Second source                        |                   Rows with both |
| ---------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------ | -------------------------------: |
| Manufacturers / brands | vPIC make (`Make_ID`, `Make_Name`)                                                             | EPA `make` column                    |                         59 of 59 |
| Models                 | EPA `baseModel`                                                                                | vPIC `GetModelsForMakeId` model name |                       412 of 510 |
| Configurations         | EPA record (`id`), model year, trim label, drive, transmission                                 | —                                    | 2,361 of 2,361 cite their record |
| Specifications         | EPA columns (`displ`, `cylinders`, `trany`, `drive`, `fuelType1`, `VClass`, `atvType`, `year`) | —                                    |                 18,511 of 18,511 |

Fields used, and how many configurations carry each: `body_style` 2,361 · `drivetrain` 2,361 ·
`fuel_type` 2,361 · `model_year` 2,361 · `transmission` 2,361 · `drivetrain_code` 2,115 ·
`displacement_l` 1,815 · `cylinders` 1,815 · `electrification` 961.

Fuel mix of the 2,361 configurations: premium gasoline 1,001 · regular gasoline 794 · battery electric
539 · diesel 12 · midgrade 8 · hydrogen 7.

## What could not be sourced, and why

These are gaps in the sources, not gaps in the work. A field the source does not publish is left out
of the record and named in that row's `unavailable` list, which is the dataset's existing rule.

| Missing                                                                                                                                                       | Why                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `power_hp`, `power_ps`, `torque_nm`                                                                                                                           | the EPA file publishes no power or torque figure. The order's illustrative `150 + i * 50` was not used: that is a fabricated number.                                                                                              |
| `fuel_consumption_km_per_l`                                                                                                                                   | the EPA publishes mpg. Converting it would put a figure in the record that no source prints, so the field stays out; the mpg column is in the raw extract for whoever adds the conversion rule and its unit to the schema.        |
| `length_mm`, `width_*`, `height_mm`, `wheelbase_mm`, `kerb_weight_kg`, `boot_capacity_l`, `seats`, `fuel_tank_l`, `top_speed_kph`, `acceleration_0_100_kph_s` | none of these is in either source.                                                                                                                                                                                                |
| `price_min`, `price_max`, `price_currency`                                                                                                                    | neither source carries a price.                                                                                                                                                                                                   |
| `drivetrain_code` on 246 configurations                                                                                                                       | the controlled vocabulary has FWD, RWD, AWD, 4WD. The EPA says "4-Wheel Drive" and "Part-time 4-Wheel Drive", which is not "AWD"; the code is left out rather than mapped to a wrong one.                                         |
| 98 of 510 model names                                                                                                                                         | vPIC publishes no model of that name for the make (the EPA trim-series naming differs). The model is still sourced to the EPA; it has one source, not two.                                                                        |
| Egypt, UAE and Saudi specification                                                                                                                            | neither source is Egyptian or Gulf. Every model this wave adds is `market: "United States"`, the market the source certifies, and each file says so in `provenance.note`. These rows are not a substitute for launch-market data. |

## Decisions a reviewer should look at

1. **Flat file layout, not `data/vehicles/<brand>/<model>/`.** The order's file list says
   `data/vehicles/<brand>/<model>/...`. The dataset gate requires every file under `data/vehicles`
   to have `id` equal to its file stem and `make` equal to its directory name
   (`scripts/ci/validate-all-data.ts`, check `envelope`), and `tools/dataset/export.py` builds
   `data/export/dataset.json` from `data/vehicles/*/*.json` while the gate compares the export with
   a recursive walk. A per-model directory would have failed both. The files are therefore
   `data/vehicles/<brand>/<model>.json`, the shape the 35 existing models already use.
2. **No database rows.** The order says "no new migration (data only)" and lists no importer, and
   this repository's standing decision is that the dataset files are the documented source for
   import while the import pipeline sits between them. So this wave produces the dataset the
   importer will read; it does not insert into `manufacturers`, `brands`, `vehicle_models`,
   `vehicle_configurations` or `vehicle_specifications`, and the Database job's counts are unchanged
   (the seed's 5 vehicles). Writing those rows needs `generations`, `production_years`, `trims`,
   `engines`, `engine_configurations`, `transmissions` and `drivetrains` as well, which is its own
   work package.
3. **16 existing models were adopted, not overwritten.** The tree already holds hand-collected
   Egypt/Gulf models cited to manufacturer pages (Toyota Camry, Corolla, RAV4, Corolla Cross, Yaris;
   Nissan Kicks, Sentra; Lexus ES, LX, RX; BMW 3 Series, X6; Audi Q5; Chevrolet Tahoe; Mercedes-Benz
   C-Class; Mitsubishi Outlander). A U.S. federal row is not a replacement for them, so the
   generator skips any model already in the tree unless this wave wrote it.
4. **One make was skipped.** The EPA lists both `MINI` and `Mini`; both normalise to the slug `mini`,
   so the second is skipped and recorded in `data/scale/brands.json` under `skipped_makes` rather
   than merged into the first.
5. **Two sources, not two-source verification.** 412 models are named by both sources. That is
   agreement between two publishers, not the verification the project requires, and nothing is
   marked `verified`: only `fn_approve_verified` may do that.
6. **176 values wait for a second source.** `tools/dataset/validate.py` flags values far from their
   own model's median (a 6-cylinder next to 4-cylinders, for instance). Those are real values, listed
   in `data/NEEDS-SECOND-SOURCE.md` and counted in `data/VALIDATION-BASELINE.json` (82 → 176). They
   are not published until an independent source agrees.

## How to reproduce

```bash
pnpm install
node --import tsx scripts/ingestion/scale-fetch.ts --epa-csv /path/to/vehicles.csv  # or no flag: download
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/run-scale.ts                 # brands -> files -> validate
pnpm validate:scale                                                                  # what CI runs: regenerate + compare + rules
python3 tools/dataset/validate.py --baseline && python3 tools/dataset/export.py
python3 tools/dataset/quality.py && python3 tools/dataset/rowcounts.py --check
```

## Gates this wave had to move, and why

- `tools/dataset/invariants.py` — the expected totals move with the data by design: 35 → 545 models,
  82 → 2,443 variants.
- `data/ROW-COUNT-STAGES.json` — rewritten by `rowcounts.py --write-baseline`, which is the tool's
  own instruction for a model added after the pre-D3 reference.
- `data/VALIDATION-BASELINE.json`, `data/NEEDS-SECOND-SOURCE.md` — rewritten by
  `validate.py --write-baseline`.
- `data/export/*`, `data/COVERAGE.md`, `apps/web/src/data/data-quality-report.json` — regenerated by
  `export.py` and `validate-all-data.ts --write`.

No gate was weakened, no check was removed, and no threshold was lowered. The CI job name
`Database (migrations, 87 constraint tests, rollback, seed) in postgres:16 container` is untouched.
