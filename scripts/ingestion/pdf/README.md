# PDF catalogue extraction (WP20)

Turns a manufacturer catalogue PDF into the figures it prints, each one attributed to the page it
was printed on and to the registered source the document belongs to. Order 012's rule — no
fabricated value, every row with a `source_id` — is what this directory is built around.

Nothing here writes to a database, opens a network connection or marks anything verified. It
produces candidates for a reviewer, and it produces the evidence a reviewer needs to check them.

## Files

| File                      | What it does                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------- |
| `parser.ts`               | Page-aware text reader: the page tree, each page's `/Contents` stream, the drawn lines       |
| `extractor.ts`            | Template loader, label matching, number parsing, confidence, refusals, and the CLI           |
| `templates/bmw.yaml`      | BMW press spec sheets (English and German labels)                                            |
| `templates/mercedes.yaml` | Mercedes-Benz technical data tables (German and English labels)                              |
| `templates/toyota.yaml`   | Toyota spec sheets (English labels)                                                          |
| `parser.test.ts`          | The reader against PDFs it builds itself: page order, filters it cannot decode, no page tree |
| `extractor.test.ts`       | The rules below, each one as a test: nulls, refusals, conflicts, source and page provenance  |

## The three rules

1. **A figure exists only if the document prints it.** A field the pages do not carry comes back
   `value: null, page: null, confidence: 0`. No default, no inference from a neighbouring field, no
   filling from another model year. The null path is the normal path, not the error path.
2. **Every extracted figure carries its provenance.** `source_id` is the registered `data_sources`
   key of the document (`source-registry.ts`), and the extractor refuses an empty one. `page` is the
   1-based page the kept value was printed on. `evidence` is the line it was read from, verbatim.
3. **A number that fails its own check is dropped, not corrected.** A candidate outside the
   template's plausible range, a candidate that will not parse, and a figure whose unit is required
   but not printed all go under `rejected` with the page and the line, and the field stays null.

Two more behaviours worth knowing:

- **A disagreement is kept, not averaged.** When the same field is printed differently on two pages,
  the stronger match is kept and the others are listed under `conflicts` with their page and value.
  A person decides which page belongs to the row.
- **`confidence` is the strength of the text match, 0–1.** It is not the database's approval
  confidence: 0012 requires an integer 90–100 set by a reviewer through `fn_approve_verified`, and
  nothing in this directory can set it.

## The confidence rubric

| Match                                                                 | `confidence` |
| --------------------------------------------------------------------- | ------------ |
| Label starts the line, figure and unit on that line                   | 1.0          |
| Label starts the line, figure beside it, unit taken from the template | 0.9          |
| Label inside the line, figure and unit on that line                   | 0.75         |
| Label inside the line, figure beside it, unit from the template       | 0.7          |
| Label alone on its line, figure on the next line                      | 0.6          |
| Nothing extracted                                                     | 0            |

The figure under a label is read only when the label's own line carries nothing else. A line that
holds text the field could not use belongs to another field, and reading past it would attach the
wrong number to a label that never claimed it.

## Numbers

Both conventions are printed and both are read: `1,998` and `1.999` are thousands separators when
they group three digits; `4,4` and `4.4` are decimals otherwise. When both separators appear, the
later one is the decimal separator. An integer field refuses a decimal rather than rounding it,
because rounding is inventing a digit the document did not print.

## Templates

A template is YAML, read by the small subset loader in `extractor.ts`: block mappings, block
sequences, plain and quoted scalars, inline lists of scalars, and whole-line `#` comments. No
anchors, no multi-line scalars, no flow mappings; the loader names the line it cannot read instead
of guessing at it.

```yaml
id: bmw
brand: BMW
languages:
  - en
  - de
notes: Where these labels come from.
fields:
  - key: displacement_cc
    target: engines.displacement_cc # table.column, checked against the schema's own columns
    type: integer # integer | decimal | text
    unit: cm3
    labels:
      - Engine capacity
      - Hubraum
    unit_aliases:
      - cm3
      - cm³
    unit_required: false
    value_index: 1 # which number on the line is this field's
    min: 600
    max: 9000
```

`target` is checked against `TARGET_COLUMNS` when the template loads, so a field the schema has
nowhere to put is refused before a document is read rather than after. `min`/`max` are plausibility
guards, not specifications: widen one only with a document that prints a figure outside it.

**Labels are copied from a document, never guessed.** A label a catalogue does not print costs a
miss; it can never produce a wrong figure. When a new document prints a spelling that is missing,
add that spelling from the document in hand and cite it in the change.

## Running it

```bash
pnpm --filter @gap/db exec tsx ../../scripts/ingestion/pdf/extractor.ts \
  --pdf /path/to/catalogue.pdf \
  --template bmw \
  --source-id bmw-press-spec-sheet \
  --out /tmp/bmw-extraction.json
```

`--template` takes a template id from `templates/` or a path to a `.yaml` file. Without `--out` the
JSON goes to stdout. The result carries `document` (page count, structure, how many streams were
decoded and skipped, and a note), `counts`, and one entry per template field in `specs`.

## What it does not do

- **No OCR.** A scanned catalogue is a picture of a page and carries no strings. The parser reports
  the pages as empty, `document.note` says how many pages were readable, and every field comes back
  null. That is the honest answer, not a bug to work around silently.
- **No database writes.** Nothing here decides a trim, a configuration or a model year; the figures
  come out keyed by the schema column they belong to and a person places them.
- **No variant selection.** A page that prints one column per engine variant matches the first line
  carrying the label. The evidence line is in the output so a reviewer can see which variant it was
  and attribute it, instead of trusting a figure that may belong to a different engine.
- **No encryption.** An encrypted PDF is refused outright; a half-read document is worse than none.

## Tests

```bash
pnpm test:ingestion
```

`parser.test.ts` and `extractor.test.ts` run with the rest of the ingestion suite and need no
database, no network and no fixture files: every PDF they read is built in memory by
`buildProbePdfPages`.
