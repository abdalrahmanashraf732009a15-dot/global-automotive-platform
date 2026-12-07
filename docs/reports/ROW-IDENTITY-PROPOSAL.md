# `row-name-collision` — a proposal that keeps every row's identity

The data-quality gate reports eight row-name-collision items across eight files, nineteen rows in all, where different vehicles share make, model, market and variant, so a consumer keyed on that name collapses them. The rows are real and different; the
name is what repeats. Nothing here merges two cars, and nothing here renames a car.

## What is actually colliding

`data/vehicles/mitsubishi/l200.json` (2 rows), `mitsubishi/montero-sport.json` (3), `toyota/corolla.json` (3), `toyota/fortuner.json` (2), `toyota/land-cruiser-300.json` (2), `toyota/land-cruiser-70-pickup.json` (2), `toyota/land-cruiser-prado.json` (3) and `toyota/rav4.json` (2) each carry several model-level rows with the same `(make, model, market, variant)` tuple.

| File                                               | Rows sharing the name |
| -------------------------------------------------- | --------------------- |
| `data/vehicles/mitsubishi/l200.json`               | 2                     |
| `data/vehicles/mitsubishi/montero-sport.json`      | 3                     |
| `data/vehicles/toyota/corolla.json`                | 3                     |
| `data/vehicles/toyota/fortuner.json`               | 2                     |
| `data/vehicles/toyota/land-cruiser-300.json`       | 2                     |
| `data/vehicles/toyota/land-cruiser-70-pickup.json` | 2                     |
| `data/vehicles/toyota/land-cruiser-prado.json`     | 3                     |
| `data/vehicles/toyota/rav4.json`                   | 2                     |

Each row is a distinct configuration, and each already carries its own
`source_url` and `retrieved_at` per field. The identity problem is in the export, not in the data:
`data/export/dataset.json` has no row id, so a consumer that keys on the name keeps one row and
silently drops the others.

## Proposal

1. **Add a stable row id to the export, derived and not invented.** `<file id>#<first 8 hex of the
sha1 of the row's filled field values>` makes the id a function of the row's own content: the
   same row exported twice gets the same id, and editing a value gives a new id, which is the
   honest signal that the row changed.
2. **Keep the display name as it is.** The name is what the manufacturer publishes; disambiguating
   it in the UI is a copy decision (for example appending the model year or body style that already
   differ between the rows) and belongs to the page, not the dataset.
3. **Make the gate check the id, not the name.** `quality.py`'s `row-name-collision` becomes an
   error when two rows share an id, and a review item (not an error) when two rows share a name.
   The finding stays visible without blocking a merge on a legitimate duplicate name.
4. **Do not delete, merge or rename anything to clear the flag.** If two rows ever turn out to be
   the same car recorded twice, that is a dedupe decision with its own evidence, made by the owner,
   not a side effect of this proposal.

## Why not the alternatives

- **Renaming the rows to be unique** invents a name the manufacturer does not use, and the rule is
  never to invent car data.
- **Merging the rows** would drop configurations a buyer can actually choose between.
- **Dropping the review item** hides a real consumer hazard: today, anything keyed on the name
  silently loses rows.

## Cost

One derived field in `tools/dataset/export.py`, one rule change in `quality.py`, one line in the
dictionary. No data file changes, so the committed dataset and its baselines stay as they are.
