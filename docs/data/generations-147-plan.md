# The 147 fabricated generations already in the database (plan only)

META-008 BR03 removes the fabrication from the pipeline. It does not touch any
database: no migration writes rows, no SQL runs here, and nothing is deleted.
This is what the existing rows need, for the owner to decide.

## What is there

Rows imported by the old importer carry a generation whose code is
`gen-<model>-<year>`, with `source_url` NULL, `retrieved_at` NULL and
`start_year` equal to the row's model year. They are indistinguishable, by
column, from a generation somebody documented — which is the reason to deal with
them before the catalogue is shown to anybody.

## The plan, in the order it has to happen

1. **Count and list them, read-only.**
   `SELECT id, model_id, code, start_year, source_url FROM generations WHERE code LIKE 'gen-%' AND source_url IS NULL;`
   Expected: 147 rows, none with a source. No write.
2. **Source the real generation for each model** from a manufacturer document,
   the same way the catalogue's other fields were sourced. Where a manufacturer
   publishes no generation, the model has none and says so.
3. **Write the sourced generation, then move the production years onto it**, in
   one transaction, with a rollback script prepared first (META-008 §1's rollback
   gate applies to any write on a shared database).
4. **Delete the fabricated rows only after step 3 is verified**, and only with the
   owner's explicit approval: a deletion on the production database is not
   something this repository may decide.

Steps 1 and 2 are read-only and can be prepared now. Steps 3 and 4 need the
owner's approval, a named rollback operator and a reviewer's sign-off, none of
which this PR supplies.
