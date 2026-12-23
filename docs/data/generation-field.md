# The generation field (META-008 BR03)

## The rule

A catalogue row belongs to a generation **only when its source states one**. The
importer reads that field and writes it. It does not derive a code, does not
build one from a model name and a year, and has no fallback.

The field the importer read before this change was `gen-<model>-<year ?? 'unknown'>`
— 147 generation codes across 152 rows, none of them from any source. A
fabricated generation is not a placeholder that reads as missing: it reads as a
fact about the car, it reaches the catalogue, and nothing downstream can tell it
from a generation somebody documented.

## What a row states

```json
"generation": {
  "code": "audi-a3-8y",
  "name": "8Y",
  "start_year": 2020,
  "end_year": null,
  "in_production": true,
  "facelift": false,
  "source_url": "https://www.audi.de/de/neuwagen/a3/",
  "retrieved_at": "2026-12-23"
}
```

Every field is required; none is defaulted. `end_year: null` with
`in_production: true` is a generation still being built — the two statements are
one fact and the check refuses them disagreeing. `source_url` is the page the
range was read from, `retrieved_at` the day it was read (stored in
`generations.retrieved_at`, migration 0053).

## What the importer does

| The row                                                                                              | The importer                                                                                   |
| ---------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| states a generation, all fields, consistent with its own year                                        | writes it: code, name, years, `source_url`, `retrieved_at`, and `production_years.is_facelift` |
| states no generation                                                                                 | **leaves the row out** and lists it under `generations.incomplete_rows` in the report          |
| states one that does not hold up (year outside the range, no source page, a date that is not a date) | refuses the import, with the reason, because that is a defect rather than a gap                |

The report prints `generations.fabricated: 0`, and the number is a constant
because no code path can build one. `packages/db/scripts/lib/generation.test.mjs`
holds the rule: a row with no generation yields no code, the importer contains no
`gen-${...}` template, and the real data file produces zero codes.

## Where the data stands (23 December 2026)

```
$ node scripts/dataset/validate-generations.mjs
rows: 152
with a source generation: 0
no generation at all (not importable): 152
generation codes built by the pipeline: 0
```

**Nothing in the catalogue is importable until its generation is sourced.** That
is the honest state, and it has a consequence worth stating plainly: the
importer now writes no catalogue rows from this file, and anything that needs the
imported catalogue (the CI catalogue import included) has nothing to read until
the field is filled from manufacturer documents.

## What filling it means

For each row, the manufacturer's own page or document that states the generation
and its production years: the code as the manufacturer writes it, the start and
end years, whether it is still produced, whether it is a facelift, and the page.
A row whose manufacturer publishes no generation (Audi's German model pages
publish no Modelljahr, for one) stays out of the catalogue rather than getting a
code invented for it.
