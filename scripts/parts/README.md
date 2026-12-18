# Parts pipeline (M2 WP21, WP44)

The pipeline that puts parts in the catalogue, the 100 part types it writes first, and the first
real feed it imports.

| File                                       | What it does                                                                                                                                                                                                                                              |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `categories.ts`                            | The 100 part types and 22 groups. Every type names the English Wikipedia article it was read from and, where the article has one, its Arabic counterpart.                                                                                                 |
| `category-seeder.ts`                       | Validates that list, then writes it to `product_categories` with its source. `--dry-run` validates with no database.                                                                                                                                      |
| `parts-importer.ts`                        | Takes a supplier feed and writes `products`. Refuses a row without a source, a category outside the seeded 100, a price with no currency, and the same sku twice.                                                                                         |
| `compatibility-builder.ts`                 | Turns fitment claims into `compatibility_records`, resolving each claim against the catalogue. A claim whose vehicle is not in the catalogue is reported, not invented.                                                                                   |
| `provenance.ts`                            | The closed list of sources a WP21 or WP44 row may name, and the only way these scripts open the database.                                                                                                                                                 |
| `catalogue-ngk.ts`                         | Reads the NGK 2026-2027 catalogue into the two feeds below: part numbers, and the applications that say what each one fits. Pure functions, so the tests run with no PDF.                                                                                 |
| `validate-parts.ts`                        | The gate on those feeds: every row names a page, every part number is the shape the catalogue prints, no invented category, no duplicate sku or claim. Prints the counts.                                                                                 |
| `feeds/ngk-2026-spark-plugs.json`          | 539 products: one per part number the catalogue's spark plug section prints.                                                                                                                                                                              |
| `feeds/ngk-2026-fitments.json`             | 7,260 fitment claims: one per part, make, model series and first model year the catalogue prints.                                                                                                                                                         |
| `catalogue-ate.ts`                         | Reads the ATE brake catalogue the same way: model header, component, one row per engine version. Files only the components the 100 categories cover.                                                                                                      |
| `feeds/ate-2026-drum-brakes-products.json` | 440 products: brake shoes and brake drums, the two components the taxonomy covers.                                                                                                                                                                        |
| `feeds/ate-2026-drum-brakes-fitments.json` | 2,261 fitment claims across 913 model series and 46 makes. The counts rose when the header rule learned accented letters: `CITROËN` had been read as part of the row above it, so 149 of its claims were filed under another make.                        |
| `catalogue-ate-wear.ts`                    | Reads the ATE wear-parts catalogue (1,726 printed pages) the same way, and files only the families the taxonomy has a category for.                                                                                                                       |
| `feeds/ate-2017-wear-products.json`        | 3,448 products: pads, shoes, discs, drums and the wear indicators the taxonomy covers.                                                                                                                                                                    |
| `feeds/ate-2017-wear-fitments.json`        | 13,933 fitment claims across 1,250 model series and 47 makes. A claim is dated by the year its own engine row prints, not by the series header; 447 claims print a year earlier than their series and carry `year_conflict` rather than a corrected year. |

## The rules the code enforces

1. **No row without a source.** `provenance.requireProvenance` refuses a row with no registered source key, no page and no fetch day. The database refuses a claim above `unverified` with no `source_id`.
2. **No invented taxonomy.** A feed can only use one of the 100 seeded category codes.
3. **No invented fitment.** The compatibility builder resolves brand, model and generation in the catalogue; anything it cannot resolve comes back as `unresolved` with the reason.
4. **Nothing is reviewed or verified by a pipeline.** Every row the pipeline writes is `unverified`: reading a page is not a review, and `in_review` is the admin console's state. 0023 attaches `vdv_require_approval` to `product_categories` and `products`, so a plain insert that writes `verified` is refused. A row becomes `verified` only through `fn_approve_verified` (extended to the WP21 tables by 0023), with a reviewer, a reason and a confidence of 90-100; `approveFitment` is that call for a fitment.

## Running it

```bash
# validate the 100 categories with no database
pnpm --filter @gap/db exec tsx ../../scripts/parts/category-seeder.ts --dry-run

# write them
pnpm --filter @gap/db exec tsx ../../scripts/parts/category-seeder.ts

# a feed: see parts-importer.ts for the row shape
pnpm --filter @gap/db exec tsx ../../scripts/parts/parts-importer.ts --feed feed.json --dry-run
```

# the first real feed: validate it, then import it

pnpm validate:parts
pnpm --filter @gap/db exec tsx ../../scripts/parts/parts-importer.ts --feed ../../scripts/parts/feeds/ngk-2026-spark-plugs.json --dry-run
pnpm --filter @gap/db exec tsx ../../scripts/parts/compatibility-builder.ts --claims ../../scripts/parts/feeds/ngk-2026-fitments.json --dry-run

# regenerate the feeds from the catalogue text (pdftotext -layout <catalogue.pdf> ngk.txt)

pnpm --filter @gap/db exec tsx ../../scripts/parts/catalogue-ngk.ts --text ngk.txt --write
pnpm --filter @gap/db exec tsx ../../scripts/parts/catalogue-ngk.ts --text ngk.txt --check

```

WP44 is the first real feed: 539 spark plug part numbers and 7,260 sourced applications from the NGK
2026-2027 catalogue, and WP44b adds 440 brake parts and 2,261 applications from the ATE drum-brake
catalogue. What the order asked for, what the source prints, and what is blocked are in
[../docs/reports/m2-wp44-parts-report.md](../../docs/reports/m2-wp44-parts-report.md). The feed is
what changes; the rules do not.
```
