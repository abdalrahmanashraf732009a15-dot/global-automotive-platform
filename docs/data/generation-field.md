# The catalogue source's generation field (META-007 F03)

خلاصة: حقل `generation` اختياري في صف الكتالوج، يقرأه المستورد بدل أن يخترع كود جيل من
الموديل والسنة. كل حقل فيه إلزامي عند وجوده، والسنة تُفحص داخل مدى الجيل، ونهاية الجيل
و«لسه بينتج» حقيقة واحدة، والـfacelift له عموده. لا تغيير في المخطط ولا ترحيل.

The importer used to build a generation out of the row itself:
`gen-<model>-<year ?? 'unknown'>`. From `apps/web/src/data/cars-pass.json` that is **147
distinct generation codes across 152 records**, none of them read from a source. A row may
now name its generation instead, and the importer writes that one.

## The field

```json
"generation": {
  "code": "XV80",
  "name": "Ninth generation",
  "start_year": 2024,
  "end_year": null,
  "in_production": true,
  "facelift": false,
  "source_url": "https://www.toyota.com.sa/en/vehicles/camry/full-specs",
  "retrieved_at": "2026-12-23"
}
```

| field           | type              | rule                                                                                                                                                                                                           |
| --------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `code`          | string            | 1–40 characters (the column is `varchar(40)`), letters, digits, `.`, `_`, `-`, starting with a letter or digit. A code that does not fit is refused, not truncated: a truncated code is a different generation |
| `name`          | string, optional  | the generation's name as the source states it; omitted or empty writes NULL                                                                                                                                    |
| `start_year`    | integer or `null` | a year ≥ 1900 and not later than next year; `null` only when the record states none, and then the range cannot be checked                                                                                      |
| `end_year`      | integer or `null` | `null` **only** when `in_production` is true                                                                                                                                                                   |
| `in_production` | boolean           | must agree with `end_year`: an open end means still produced, a stated end means it is not. The two are one fact and are checked as one                                                                        |
| `facelift`      | boolean           | written to `production_years.is_facelift`, which the baseline already has                                                                                                                                      |
| `source_url`    | string            | an absolute `http(s)` URL — the page the generation was read from                                                                                                                                              |
| `retrieved_at`  | string            | `YYYY-MM-DD`                                                                                                                                                                                                   |

Every field is required when `generation` is present. Nothing is defaulted: a missing
`facelift` is refused rather than read as `false`, because "the source did not say" and "the
source said no" are different facts.

## What the checks are

`packages/db/scripts/lib/generation.mjs` holds them, pure and without a database:

- **the range** — a row's model year must satisfy `start_year ≤ year ≤ end_year`, and for a
  generation still in production the upper bound is next year (the furthest a model year may
  legitimately reach).
- **the open end** — `end_year === null` ⇔ `in_production === true`.
- **the row with no year** — not a defect. The year is nullable since migration 0007 and the
  row is imported with NULL; the check reports that the range is not checkable instead of
  passing it silently.
- **the generation with no start year** — allowed (the record may state a code and a page and
  no year), with the same note.

A generation that fails is a **refused record**: the importer's existing rule is that one
refused record rolls the whole import back, so a bad generation stops the run rather than
writing half a catalogue.

## Why no row carries the field yet

The repository holds a generation record for **6 of the 35 files** in `data/vehicles/`, and
only **one** of those six names a code (`data/vehicles/audi/a6.json` states that its source
names no generation code). **None** of the six states a start or an end year. Populating the
field from that material would mean inventing the years, which the project's data rules
forbid, so the field is left unpopulated and the fallback keeps every row importing exactly
as it does today. `docs/data/generations-147-plan.md` is how the 147 fabricated generations
get replaced once the years are sourced.

## Where the code lives

| file                                          | what it does                                                                                                    |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `packages/db/scripts/lib/generation.mjs`      | `checkGeneration()` and `generationFromRow()`, pure                                                             |
| `packages/db/scripts/lib/generation.test.mjs` | 16 tests: the range, the open end, the facelift, the missing year, the fallback                                 |
| `packages/db/scripts/import-cars-pass.mjs`    | reads the field, refuses a row whose generation does not fit, writes `end_year`, `source_url` and `is_facelift` |
| `scripts/dataset/validate-generations.mjs`    | the report over the data file, before any import                                                                |

```
node scripts/dataset/validate-generations.mjs
node --test packages/db/scripts/lib/generation.test.mjs
```
