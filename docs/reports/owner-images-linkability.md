# How many of the owner's 199 pictures can be attached to a model and a version today

META-008 BR02 (b). The question is not how many files were delivered — 199 were — but how
many of them the catalogue importer can attach to a catalogue row, and therefore to a model
and a version. The numbers below are computed from the data, not estimated, and
`packages/db/scripts/lib/image-kind.test.mjs` recomputes every one of them and fails when
they no longer match this page.

## Method

The importer's own resolution, copied verbatim into the test:

1. The rows: `apps/web/src/data/cars-pass.json` — the file the importer reads by default
   (`FILE = process.argv[2] ?? 'apps/web/src/data/cars-pass.json'`), filtered to the rows it
   imports (`catalogue_eligible !== false`).
2. The files: `apps/web/public/cars/` — the directory `CAR_DIR` names.
3. The keys: `carFileIndex()` maps a file's stem (the name with the pipeline's `-<8 hex>`
   suffix and the extension removed) to the file; `resolveCarFile()` looks a row's `image`
   key up by that stem.
4. The licence records: `licenceIndex()` over `docs/licenses/*.json`, which maps each file
   path to the asset that lists it and that asset's `kind`.

## The counts

| what                                                        | count | where it comes from                                            |
| ----------------------------------------------------------- | ----: | -------------------------------------------------------------- |
| rows in the import file                                     |   111 | `cars-pass.json`, `catalogue_eligible !== false`               |
| rows that carry an `image` key                              |   111 | `cars-pass.json`                                               |
| rows whose key resolves to a file on disk                   |    24 | `apps/web/public/cars/` via `resolveCarFile()`                 |
| **rows whose key resolves to one of the owner's 199 files** | **0** | the 199 files in `owner-images-2026-12-22.json`                |
| rows whose key resolves to no file at all                   |    87 | keys such as `/downloads/car-eu-toyota-corolla-1-8-hybrid.jpg` |
| owner files delivered                                       |   199 | `docs/licenses/owner-images-2026-12-22.json`                   |
| owner files present in `apps/web/public/cars/`              |   199 | the directory                                                  |
| owner files a row names                                     |     0 | intersection of the two sets above                             |

The 24 rows that resolve are rows whose keys name the 54 illustrations of the earlier
catalogue pass (`car-<row id>.jpg` → `car-<row id>-<hash>.jpg`, recorded as
`cars-pass-images-project-renders`, kind `generated-image`); the other 30 illustrations
belong to rows the file marks not eligible, which the importer does not read. The owner's
files are named `image-<8 hex>.jpg`, and no row's key names one.

## What that means

- **Affected models: 0.** Relaxing the picture check to accept `owner-image` (META-007 F02)
  changes the outcome for no row, because no row points at an owner file. The fix is correct
  and inert: it removes a refusal that would have blocked every owner picture the moment a
  row named one, and it blocks none today.
- **Linkable pictures: 0 of 199.** A picture can only be attached to a model and a version
  through a row, and no row carries one. The 199 files exist, are recorded, and are covered
  by the owner's authorisation; none of them is connected to a car.
- **What would raise the number, and is not done here:** a mapping from the owner's row
  (`owner_row` / `owner_name`) to a catalogue row id, or rows whose `image` key names
  `image-<hash>.jpg`. Either is a data change, and either still needs the separate linking
  step — the importer stages a draft file and a draft licence and writes no
  `vehicle_images` row (`images_linked: 0` in its own report).

## The 22 that look like a row, and are not one

Twenty-one owner names match an eligible catalogue row's make and model once case, punctuation and the
year are folded away (for example `Alfa Romeo Tonale — 2023` against the row
`eu-alfa-romeo-tonale-1-5-160`). That is a text match, not a link: it does not say the
picture is of that trim or that year, it is not used by any code path, and it is not counted
above. Recording it here keeps it from being mistaken later for a mapping that exists.

## How to reproduce

```
node --test packages/db/scripts/lib/image-kind.test.mjs
```

The test named `the linkability report matches the data` recomputes the table above and
fails on any difference.
