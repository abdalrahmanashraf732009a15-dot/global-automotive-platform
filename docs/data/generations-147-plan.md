# Plan: the 147 fabricated generations (META-007 F03)

خلاصة: خطة ترحيل مكتوبة للـ147 جيلًا المولّدة، بلا تغيير مخطط وبلا ترحيل في هذا الفرع.
الخطة نفسها لم تُنفَّذ: لا SQL على قاعدة إنتاج، ولا ملف migration، ولا كتابة.

## What exists today

The importer builds one generation per row out of the row itself:

```
shortCode(`gen-${r.model}-${r.year ?? 'unknown'}`, 30)
```

Measured on `apps/web/src/data/cars-pass.json` (152 records, 111 eligible) with
`node scripts/dataset/validate-generations.mjs`:

| measure                                            | value            |
| -------------------------------------------------- | ---------------- |
| rows in the data file                              | 152              |
| eligible rows (imported)                           | 111              |
| distinct fabricated generation codes over all rows | **147**          |
| rows with no model year (imported with NULL)       | 28 (21 eligible) |

So a catalogue of 111 imported records produced 147 generation rows. A generation row is a
**production span** — a code, a start and an end — not a model year, and none of these 147
came from a page anyone read.

## What replaces them

A row may name its generation, with its years and the page they came from:
`docs/data/generation-field.md`. Once a row carries that field, the importer writes the real
generation and does not build a code of its own. The fabricated generation is then an orphan
of the old path, and the plan below retires it.

## The plan, in stages

Each stage is separate, reversible, and needs its own approval. **Nothing in this branch runs
any of them.**

### Stage 0 — count, read-only

Two read-only queries, run before and after every later stage. They touch nothing:

```sql
-- the fabricated rows, by the only shape they have
SELECT count(*) AS fabricated
FROM generations g
WHERE g.code LIKE 'gen-%' AND g.source_url IS NULL;

-- what would be orphaned if they went away
SELECT g.id, g.code, g.start_year, g.end_year, count(py.id) AS production_years
FROM generations g LEFT JOIN production_years py ON py.generation_id = g.id
WHERE g.code LIKE 'gen-%' AND g.source_url IS NULL
GROUP BY g.id ORDER BY g.code;
```

The `source_url IS NULL` half matters: a real generation written through the new path always
carries the page it was read from, so the two populations cannot be confused.

### Stage 1 — source the generations (data pass, no database)

For each model, read the maker's page and fill `generation` in the data file: code, start
year, end year or still in production, facelift, page, day. Where the source states no year,
the field says `null` and the row keeps its NULL year; where it states no code, the row is
left without a generation rather than given an invented one.

**Gate:** `node scripts/dataset/validate-generations.mjs` must report 0 invalid generations,
and `fabricated_fallback` must fall by exactly the number of rows that gained a generation.

### Stage 2 — import into a scratch database

`pnpm db:migrate:deploy` + `pnpm db:seed` on a throwaway database (the a11y workflow already
builds one per run), then the importer against it. Compare, on the scratch database only:

- generations with `source_url IS NOT NULL` = the rows that named one;
- fabricated codes that no longer appear;
- `production_years` counts unchanged (the import must not lose a model year).

### Stage 3 — map and repoint (the data migration, its own approval)

For every fabricated generation that a real one supersedes:

1. choose the real generation for the model whose range contains the fabricated row's
   `start_year` (the row's model year, or NULL);
2. `UPDATE production_years SET generation_id = <real>` for its production years;
3. `DELETE FROM generations WHERE id = <fabricated>` **only when it has no production years
   left** — the importer never deletes, and neither should this without the count proving it;
4. rows whose year is NULL and whose source names no generation stay on the fallback and are
   listed in the report; they are not guessed onto a generation.

The migration is a **data** migration, not a schema change: no column is added, dropped or
retyped, so it is a script with a recorded before/after count, not a `packages/db/migrations`
file.

### Stage 4 — rollback

Before Stage 3, dump the affected rows:

```sql
COPY (SELECT * FROM generations WHERE code LIKE 'gen-%') TO '/tmp/generations-fabricated.csv' CSV HEADER;
COPY (SELECT * FROM production_years WHERE generation_id IN (SELECT id FROM generations WHERE code LIKE 'gen-%')) TO '/tmp/production-years-before.csv' CSV HEADER;
```

Rollback is re-inserting from those two files, in that order. If the dump is missing, Stage 3
does not start.

## What is open

- **Which of the 6 real generations map to which models.** The order states 6 real and 147
  generated; the repository does not pair them, and pairing them needs the sourced pass in
  Stage 1.
- **The 28 rows with no year.** 21 are imported. They can only be mapped by a generation the
  source names, never by year. Until then they keep `gen-<model>-unknown-<hash>`.
- **`source_id`.** `generations.source_id` points at a `data_sources` row when the page is
  registered there. This branch writes `source_url` only; registering the sources is a
  separate decision.
