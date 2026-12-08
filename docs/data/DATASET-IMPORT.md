# Importing the car dataset

`data/vehicles/**/*.json` is import input. The site reads Postgres, never the files.
`packages/db/src/dataset/import.ts` is the only writer.

```
pnpm db:import-dataset -- --batch batch-2026-12-07      # one batch, checked against its manifest
pnpm db:import-dataset -- --file data/vehicles/toyota/corolla.json
pnpm db:import-dataset -- --make toyota
pnpm db:import-dataset -- --dry-run                     # validate and report, write nothing
pnpm db:import-dataset -- --rebuild                     # delete the catalogue rows, then import
```

A batch manifest (`data/batches/<id>.json`) records the sha256 of every file it holds. Editing a
file under `data/vehicles/` therefore refuses the run until the manifest is regenerated:

```
pnpm db:make-batch -- --id batch-2026-12-07 --description "<the existing description>" \
  --file <absolute path to each file the batch already listed>
```

Paths given to `--file` are resolved from the working directory, which for the pnpm script is
`packages/db`, so pass absolute paths.

## An import must not grow the catalogue silently

The importer updates a row it can recognise and never deletes one. Recognising a row means
matching its identity, and the identity contains values that a correction can change:

- a named trim's identity is its printed name; a model-level row's identity is its powertrain
  triple (engine configuration, transmission, drivetrain), because that is the only thing that
  separates model-level rows from each other;
- the drivetrain component is resolved from the value text, so correcting that text can resolve
  a different component and change the identity.

When the identity changes, the corrected row arrives as a **new row** and the old one stays. A
second import of corrected data therefore grows the catalogue, and nothing in the run says so
except the counts. Measured on 2026-12-08: a corrected batch re-imported into a catalogue of 108
configurations produced 111, with the three old rows still present.

So the importer refuses to commit a run that would add a configuration for a car the catalogue
already holds under a different identity. The snapshot of the rows present before the run is kept
in a temp table, and just before `COMMIT` any new configuration with the same production year,
the same engine, transmission and drivetrain, and the same trim name or a blank one on either side
is a collision. A genuinely new grade has a different name, and a new car has a different
production year or powertrain, so neither is touched. The run is one transaction, so a collision
rolls the whole import back and nothing is half written:

```
Refusing to commit: this import adds 1 configuration(s) for a car the catalogue already holds
under a different identity, because a row whose identity changed (a trim that becomes model level,
a component that resolves differently) arrived as a new row while the old one stayed. Nothing was
written. Use --rebuild to delete the catalogue rows and import into an empty catalogue.
```

Measured on 2026-12-08 against a catalogue built from the pre-correction manifests: the corrected
batch was refused with that message and the catalogue stayed at 108 configurations and 3672
specification rows; the same batch with `--rebuild` went 108 → 82 → 104 → 108 across the three
batches, ending at 78 named trims and 30 model-level ones.

An import that only corrects values without changing an identity is allowed and updates the rows
in place: `packages/db/src/dataset/row-identity.test.ts` covers exactly that case, and replaying
the three batches into a populated database left every count identical.

`--dry-run` is still allowed against a populated database: it writes nothing and is the useful
diagnostic.

## What `--rebuild` does

Inside the same transaction as the import:

1. Refuses if any table the importer does not own still references the catalogue
   (`user_vehicles`, `cart_items`, `saved_builds`, `favorites`, `compatibility_records`,
   `vehicle_3d_models`, `articles`, `product_specifications`). It names the tables and their row
   counts and deletes nothing, because a rebuild would delete or orphan user data.
2. Otherwise deletes, children first: `vehicle_specifications`, `vehicle_prices`,
   `vehicle_images`, `dimensions`, `vehicle_configurations`, `trims`, `production_years`,
   `generations`, `vehicle_models`, `engine_configurations`.
3. Imports, then prints `catalogueBefore` and `catalogueAfter` in the run summary.

Vocabulary the importer upserts by code (brands, manufacturers, markets, engines, transmissions,
drivetrains, specification definitions, data sources, content levels) is left in place: it cannot
duplicate, and other domains reference it.

Never run `--rebuild` against a database whose contents you do not own. It deletes rows.

## Known limitation

There is no identity-based delete or update path yet. Until there is, a correction to a row whose
identity changes needs a rebuild, and a rebuild needs an empty-of-user-data database. Adding the
delete path is the change that would let corrections be applied in place.

## Checking a run

The run row is `dataset_import_runs`; refusals land in `dataset_import_rejections` with a reason
code. `tools/dataset/rowcounts.py --check` and `tools/dataset/invariants.py` check the dataset
files, not the database. For the database:

```sql
SELECT count(*) FROM vehicle_configurations;                       -- 108 for the current batches
SELECT trim_kind, count(*) FROM trims GROUP BY 1;                  -- 78 named_trim, 30 model_level
SELECT count(*) FROM vehicle_specifications;                       -- 3672
```
