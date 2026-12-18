# data/egypt — the Egyptian catalogue, models layer

The catalogue is the Egyptian market's own: the models a dealer or the manufacturer's Egyptian
distributor actually publishes, read from their pages on the date recorded next to each source.
301 models from 47 brands are in this package (WP58, order 060).

This directory holds the models layer only. Generations, production years, trims, engines and
configurations are other packages; they attach to a model by `model_id`
(`generations.model_id`), so nothing here changes when they land.

## Files

| File                  | What it is                                                                                                                                                                                                                                                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sources.json`        | one record per page read: `id`, `brand`, `url`, `page_title`, `retrieved_at`, `transport`, the terms reading for that page, and the `evidence` block — `sha256`, `bytes` and `lines` of the evidence file that was read. Derived from the evidence files by `scripts/ingestion/egypt-catalog/sources.ts`; never hand-edited |
| `models/<brand>.json` | one file per brand: the models that brand's Egyptian catalogue publishes, each with the source it came from and the line of that source's evidence file that carries its name                                                                                                                                               |

The page text itself is **not** in this repository. Each source records the hash, size and line
count of the file that was read; those files are kept outside the tree, in `EGYPT_EVIDENCE_DIR`
(default `.cache/egypt-evidence`, git-ignored). A reviewer holding a copy can hash it and land on
the line a row cites, and the repository carries no page text at all.

## A model row

```json
{
  "name": "Land Cruiser Prado",
  "slug": "toyota-land-cruiser-prado",
  "body_style": null,
  "source_id": "toyota-landcruiser-prado-eg",
  "evidence_kind": "page_heading",
  "evidence_line": 23
}
```

- `name` is the dealer's own wording, untranslated and not normalised: `The Sportage` is how Kia
  Egypt writes it, `ALL-NEW PATROL` is how Nissan Egypt writes it, `F‑TYPE` carries the
  non-breaking hyphen Jaguar prints.
- `evidence_line` is the 1-based line of the source's evidence file the name was read from.
  `evidence_kind` says what sort of line it is: `page_heading`, `page_line` or `page_title`. The
  gate checks that the line exists in the file (it is not past the file's own line count); it
  cannot check the words on it, because the words are not in the repository.
- `body_style` is `null` on every row: no range page in this package publishes one per model.
- `source_id` points into `sources.json`. Every row has one; the validator refuses a row without.
- `model_year` appears only where the page prints a year for that model.

## The pipeline

```sh
pnpm sources:catalog      # rebuild sources.json from the evidence files' headers and hashes
pnpm ingest:catalog --fetch            # read every brand's page again (robots.txt first)
pnpm dedupe:catalog       # slug/name collisions refused, near-duplicates reported
pnpm validate:catalog     # the gate: source, evidence, no price, uniqueness, size
```

`run.ts --from <dir>` reads pages already fetched through the agent fetch tool, for the dealer
sites that answer 403 to this network; the evidence file records that route in its header.

## The rules the gate enforces

1. No row without a source, and no source that is not in the registry.
2. Every source carries its manifest: url, retrieval date, terms reading, transport, and the
   `sha256`, byte size and line count of the evidence file read.
3. Every row cites a line that the evidence file actually has.
4. No price, trim, engine, power or generation: the schema is closed to the models layer, and a
   currency amount or a price-shaped key is refused anywhere in the catalogue.
5. What the gate cannot prove without the text: that a name is printed on the line a row cites.
   The hash and the line count replace that check; the archived file is what settles it.
6. Nothing is verified. Every row the importer writes is `unverified`; a level above that needs
   a person, a date and a source (migration 0032).
7. Fewer than 300 models or 35 brands fails the gate.
