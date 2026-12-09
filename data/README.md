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
- `not_recorded`: every field the row does not carry and that was never established as absent from
  the page, either because the field was added to the schema after the row was written or because
  nobody read it yet. A field is in `not_recorded` when saying it is `unavailable` would be a claim
  about the page that was never checked.

## Rules

1. Nothing enters without a source. A field with no source stays empty. A field the row does not
   carry is in `unavailable` only when the page was read and does not publish it; otherwise it is in
   `not_recorded`, and `tools/dataset/verify.py` fails if a field is in neither.
2. No estimates, no conversions that change the meaning, no values copied from aggregators, blogs or dealer listings.
3. Sources are official brand sites for a region (Toyota/Lexus Saudi Arabia, Nissan Saudi Arabia and Egypt, MG Egypt, Chery Egypt, Mitsubishi Saudi Arabia, Chevrolet Arabia). Some of these sites are run by the importer; the dataset does not distinguish.
4. Values are as published for that market. Egypt and Saudi Arabia specs can differ for the same model name; `market` says which one.
5. Where a page lists grade names separately from the spec blocks (Mitsubishi), names are matched by page order and the variant name says so. Where no name is shown the variant says so.
6. Pages were fetched politely (one request per page, robots.txt read first). Sites whose robots.txt could not be read or whose terms restrict reuse were left out (Hyundai UAE, Kia UAE).
7. Two independent publishers, or the value is not confirmed. A manufacturer and its official
   distributor in a market count as one publisher when they belong to the same entity or group; a
   government body or an accredited database may be the independent second source once its entity
   and terms are documented; every value keeps its source, reference URL, market and date accessed.
   The rule, and where each part of it is enforced, is in
   [docs/data/VERIFICATION-POLICY.md](../docs/data/VERIFICATION-POLICY.md).
8. The launch imports ten brands. SEAT, Citroen, Opel, Skoda, JAC, Isuzu and Subaru are deferred
   for a later phase (owner decision, 2026-12-09), and nothing collected about them is deleted:
   [docs/data/BRAND-SCOPE.md](../docs/data/BRAND-SCOPE.md).

## Fields added after the first review (4 Dec 2026)

- `width_body_mm` and `width_with_mirrors_mm` are separate fields. The Nissan Patrol page
  publishes width with mirrors; every other page publishes body width. They are no longer
  one column.
- `power_basis` and `torque_basis` say what the figure measures: `engine`, `combined`
  (the page says Combined, i.e. the hybrid system), or `front/rear pair published`.
- `torque_front_nm` and `torque_rear_nm` hold a published pair instead of picking one number.
  The RAV4 hybrid rows used to carry 121 Nm, the rear motor figure, as the engine torque.
- Every variant carries `measurement_definition`, a plain-language note per field, so two
  numbers measured differently are never compared.
- `model_year`, `price_min`, `price_max`, `price_currency` are reserved for the commerce pass
  and are empty wherever the page publishes nothing.
- Two trims with an identical spec block on the page are collapsed into one row whose name
  lists both trims, instead of padding the variant count with rows that differ in nothing.

## Rebuild and check

```
python3 tools/dataset/collect.py <snapshot_dir>   # rebuilds data/vehicles from fetched page text; fails if any evidence text is not on the page
python3 tools/dataset/export.py                   # rebuilds data/export and data/COVERAGE.md
python3 tools/dataset/verify.py                   # fails if any field lacks source URL, date or evidence
```

Page snapshots are not stored in the repo (third-party pages). Each field's `evidence` is the quote that was checked against the page at retrieval.
