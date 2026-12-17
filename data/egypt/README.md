# data/egypt — the Egyptian catalogue, models layer

The catalogue the site sells from is the Egyptian market's own: the models a dealer or the
manufacturer's Egyptian distributor actually publishes, read from their pages on the date
recorded next to each source.

This directory holds the models layer only. Generations, production years, trims, engines and
configurations are the next packages; they attach to a model by `model_id`
(`generations.model_id`), so nothing here changes when they land.

## What is here, and what is deliberately not

The repository is public, so it holds **the facts and the manifest, never the pages**. For each
page read there is a manifest record: the URL, the date it was read, the terms reading, and a
SHA-256 of the page-text snapshot with its byte and line count. The snapshot itself is held
**outside this repository**. For each model there is the name the dealer prints and the line of
that external snapshot the name was read at.

No page text, no price and no HTML is stored here. A price a dealer prints stays outside the
repository with the snapshots; the catalogue needs the model and the fact that it is sold, and
a price is a configuration fact for a later package anyway.

## Files

| File                  | What it is                                                                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sources.json`        | One manifest record per page read: `id`, `brand`, `manufacturer`, `source_url`, `retrieved_at`, `snapshot` (`file`, `sha256`, `bytes`, `lines`) and the terms reading.  |
| `models/<brand>.json` | One file per brand: the models that brand's Egyptian catalogue publishes, each with the source it came from and the line of the external snapshot its name was read at. |

## A model row

```json
{
  "name": "Land Cruiser Prado",
  "slug": "toyota-land-cruiser-prado",
  "body_style": null,
  "source_id": "toyota-land-cruiser-prado-eg",
  "evidence": { "kind": "heading", "line": 114 }
}
```

- `name` is the dealer's own wording, untranslated and not normalised: `The Sportage` and
  `The K4` are how Kia Egypt writes them, `ALL-NEW PATROL` is how Nissan Egypt writes it.
- `evidence` is an anchor, not a quote. `kind` says what the line is: `heading` (a markdown
  heading the page prints for that model), `line` (a plain line of the page that names it), or
  `title` (the page's `<title>`, for the dealer sites whose model page carries the name only
  there, in which case `line` is `null`). `line` is the 1-based line of the external snapshot,
  whose SHA-256 is in `sources.json`, so the row can be re-checked against the exact file it
  was read from.
- `body_style` is `null` on every row: no range page in this package publishes a body style
  per model, and a value nobody published is not written here.
- `source_id` points into `sources.json`. Every row has one; the validator refuses a row
  without one.

## A source manifest record

```json
{
  "id": "toyota-land-cruiser-prado-eg",
  "brand": "Toyota",
  "manufacturer": "Toyota",
  "source_url": "https://toyota.com.eg/en/models/land-cruiser-prado",
  "retrieved_at": "2026-12-16",
  "snapshot": {
    "file": "egypt-catalogue-snapshots-2026-12-16/toyota-land-cruiser-prado-eg.txt",
    "sha256": "…64 hex…",
    "bytes": 3478,
    "lines": 97
  },
  "terms": { "reading": "proprietary-source", "checked_at": "2026-12-16", "note": "…" }
}
```

`snapshot.file` is a name in the external snapshot store, not a path in this repository.

## Reading the rule that governs these files

`scripts/ingestion/egypt/validate-egypt.mjs` is the gate:

```sh
node scripts/ingestion/egypt/validate-egypt.mjs                          # files only
node scripts/ingestion/egypt/validate-egypt.mjs --import-check           # files, then the database
node scripts/ingestion/egypt/validate-egypt.mjs --verify-snapshots DIR   # files, then the external copies
```

It refuses page text, HTML or a price in the tree, a row with no source, an anchor that does not
resolve inside the snapshot its manifest describes, a malformed or missing hash, a duplicate slug
or name, an unknown key, and a retrieval date outside the project's window. `--import-check` runs
the importer twice and asserts what landed: `source_id` set, `verification_status = 'unverified'`,
`status = 'draft'`, and no generation hanging off an imported model. `--verify-snapshots DIR`
re-hashes the external copies against the manifest and requires each model's name to appear on the
line its anchor names; it is the check that a name was read and not typed in from memory, and it
runs wherever the snapshots are held.

The importer is `packages/db/scripts/import-egypt-catalogue.mjs`; it writes this dataset into
PostgreSQL and nothing else.
