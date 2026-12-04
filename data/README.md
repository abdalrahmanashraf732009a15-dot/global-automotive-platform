# Canonical vehicle dataset

One place for all vehicle data the site will be built from. Status: **first batch, 2026-12-04. Not approved, owner decides.**

## Structure

```
data/vehicles/<make>/<model>.json   one file per model (source of truth)
data/export/dataset.json            the whole dataset in one file (nested)
data/export/dataset-fields.csv      one row per field value, with its own source URL, date and page evidence
data/export/dataset-variants.csv    one row per variant, one column per field; blank = not published on the source page
data/COVERAGE.md                    counts and coverage per field and per model (generated)
tools/dataset/                      collector, parsers, export and integrity check
```

Each model file has `variants[]` (the trims or engine versions the source page lists). Each variant has:

- `fields`: every present value carries its own `source_url`, `retrieved_at` and `evidence` (the exact text read from the page).
- `unavailable`: every field the page does not publish. Left empty on purpose.

## Rules

1. Nothing enters without a source. A field with no source stays empty.
2. No estimates, no conversions that change the meaning, no values copied from aggregators, blogs or dealer listings.
3. Sources are official brand sites for a region (Toyota/Lexus Saudi Arabia, Nissan Saudi Arabia and Egypt, MG Egypt, Chery Egypt, Mitsubishi Saudi Arabia, Chevrolet Arabia). Some of these sites are run by the importer; the dataset does not distinguish.
4. Values are as published for that market. Egypt and Saudi Arabia specs can differ for the same model name; `market` says which one.
5. Where a page lists grade names separately from the spec blocks (Mitsubishi), names are matched by page order and the variant name says so. Where no name is shown the variant says so.
6. Pages were fetched politely (one request per page, robots.txt read first). Sites whose robots.txt could not be read or whose terms restrict reuse were left out (Hyundai UAE, Kia UAE).

## Rebuild and check

```
python3 tools/dataset/collect.py <snapshot_dir>   # rebuilds data/vehicles from fetched page text; fails if any evidence text is not on the page
python3 tools/dataset/export.py                   # rebuilds data/export and data/COVERAGE.md
python3 tools/dataset/verify.py                   # fails if any field lacks source URL, date or evidence
```

Page snapshots are not stored in the repo (third-party pages). Each field's `evidence` is the quote that was checked against the page at retrieval.
