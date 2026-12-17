# data/egypt — the Egyptian catalogue, models layer

The catalogue the site sells from is the Egyptian market's own: the models a dealer or the
manufacturer's Egyptian distributor actually publishes, read from their pages on the date
recorded next to each source.

This directory holds the models layer only. Generations, production years, trims, engines and
configurations are the next packages; they attach to a model by `model_id`
(`generations.model_id`), so nothing here changes when they land.

## Files

| File                        | What it is                                                                                                                                                                                                           |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sources.json`              | One record per page read: `id`, `brand`, `url`, `page_title`, `retrieved_at`, `snapshot`, and the terms reading for that page.                                                                                       |
| `snapshots/<source_id>.txt` | The page text as the fetch tool returned it on the retrieval date, with a header naming the url and the date. Evidence lines are checked against this file, so a row can be re-checked offline, without the network. |
| `models/<brand>.json`       | One file per brand: the models that brand's Egyptian catalogue publishes, each with the source it came from and the evidence line that carries its name.                                                             |

## A model row

```json
{
  "name": "Land Cruiser Prado",
  "slug": "toyota-land-cruiser-prado",
  "body_style": null,
  "source_id": "toyota-land-cruiser-prado-eg",
  "evidence_kind": "page_heading",
  "evidence": "### Land Cruiser Prado"
}
```

- `name` is the dealer's own wording, untranslated and not normalised: `The Sportage` and
  `The K4` are how Kia Egypt writes them, `ALL-NEW PATROL` is how Nissan Egypt writes it.
- `evidence` is a line that is in the snapshot verbatim, and `name` has to appear inside it.
  `evidence_kind` says where the line came from: `page_heading` (a markdown heading),
  `page_line` (a plain line of the page), or `page_title` (the page's `<title>`, for the
  dealer sites whose model page carries the name only there).
- `body_style` is `null` on every row: no range page in this package publishes a body style
  per model, and a value nobody published is not written here.
- `source_id` points into `sources.json`. Every row has one; the validator refuses a row
  without one.

## Reading the rule that governs these files

`scripts/ingestion/egypt/validate-egypt.mjs` is the gate:

```sh
node scripts/ingestion/egypt/validate-egypt.mjs            # files only
node scripts/ingestion/egypt/validate-egypt.mjs --import-check   # files, then the database
```

It refuses a row with no source, a name that is not printed in the snapshot, a snapshot whose
header disagrees with the registry, a duplicate slug or name, an unknown key, and a retrieval
date outside the project's window. `--import-check` runs the importer twice and asserts what
landed: `source_id` set, `verification_status = 'unverified'`, `status = 'draft'`, and no
generation hanging off an imported model.

The importer is `packages/db/scripts/import-egypt-catalogue.mjs`; it writes this dataset into
PostgreSQL and nothing else.
