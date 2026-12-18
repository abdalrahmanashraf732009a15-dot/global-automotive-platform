# data/egypt — the Egyptian catalogue, models layer

The catalogue is the Egyptian market's own: the models a dealer or the manufacturer's Egyptian
distributor actually publishes, read from their pages on the date recorded next to each source.
301 models from 47 brands are in this package (WP58, order 060).

This directory holds the models layer only. Generations, production years, trims, engines and
configurations are other packages; they attach to a model by `model_id`
(`generations.model_id`), so nothing here changes when they land.

## Files

| File                        | What it is                                                                                                                                                                                                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sources.json`              | one record per page read: `id`, `brand`, `url`, `page_title`, `retrieved_at`, `transport`, `snapshot`, and the terms reading for that page. Derived from the snapshot headers by `scripts/ingestion/egypt-catalog/sources.ts`; never hand-edited |
| `snapshots/<source_id>.txt` | the page text as the fetch returned it, under a header naming the url, the date and the route. Evidence lines are checked against this file, so a row can be re-checked offline                                                                  |
| `models/<brand>.json`       | one file per brand: the models that brand's Egyptian catalogue publishes, each with the source it came from and the evidence line that carries its name                                                                                          |

## A model row

```json
{
  "name": "Land Cruiser Prado",
  "slug": "toyota-land-cruiser-prado",
  "body_style": null,
  "source_id": "toyota-landcruiser-prado-eg",
  "evidence_kind": "page_heading",
  "evidence_line": 42
}
```

- `name` is the dealer's own wording, untranslated and not normalised: `The Sportage` is how Kia
  Egypt writes it, `ALL-NEW PATROL` is how Nissan Egypt writes it, `F‑TYPE` carries the
  non-breaking hyphen Jaguar prints.
- `evidence_line` is the line of the archived page text the name was read from, counted from 1.
  `evidence_kind` says what kind of line it is: `page_heading`, `page_line` or `page_title`. The
  validator refuses a line number past the end of the page the source's `snapshot_lines` names.
- `body_style` is `null` on every row: no range page in this package publishes one per model.
- `source_id` points into `sources.json`. Every row has one; the validator refuses a row without.
- `model_year` appears only where the page prints a year for that model.

## The pipeline

```sh
pnpm sources:catalog      # rebuild sources.json from the snapshot headers
pnpm ingest:catalog --fetch            # read every brand's page again (robots.txt first)
pnpm dedupe:catalog       # slug/name collisions refused, near-duplicates reported
pnpm validate:catalog     # the gate: source, evidence, no price, uniqueness, size
```

`run.ts --from <dir>` reads pages already fetched through the agent fetch tool, for the dealer
sites that answer 403 to this network; the snapshot records that route in its header.

## The rules the gate enforces

1. No row without a source, and no source that is not in the registry.
2. A name must be printed in the snapshot its source points at, on the evidence line it names.
3. A snapshot's header must agree with the registry, so a page cannot be re-dated without being
   read again.
4. No price, trim, engine, power or generation: the schema is closed to the models layer, and a
   price anywhere in an evidence line is refused.
5. Nothing is verified. Every row the importer writes is `unverified`; a level above that needs
   a person, a date and a source (migration 0032).
6. Fewer than 300 models or 35 brands fails the gate.
