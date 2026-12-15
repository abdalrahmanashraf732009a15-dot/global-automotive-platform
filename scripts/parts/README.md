# Parts pipeline (M2 WP21)

The pipeline that puts parts in the catalogue, and the 100 part types it writes first.

| File                       | What it does                                                                                                                                                            |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `categories.ts`            | The 100 part types and 22 groups. Every type names the English Wikipedia article it was read from and, where the article has one, its Arabic counterpart.               |
| `category-seeder.ts`       | Validates that list, then writes it to `product_categories` with its source. `--dry-run` validates with no database.                                                    |
| `parts-importer.ts`        | Takes a supplier feed and writes `products`. Refuses a row without a source, a category outside the seeded 100, a price with no currency, and the same sku twice.       |
| `compatibility-builder.ts` | Turns fitment claims into `compatibility_records`, resolving each claim against the catalogue. A claim whose vehicle is not in the catalogue is reported, not invented. |
| `provenance.ts`            | The closed list of sources a WP21 row may name, and the only way these scripts open the database.                                                                       |

## The rules the code enforces

1. **No row without a source.** `provenance.requireProvenance` refuses a row with no registered source key, no page and no fetch day. The database refuses a claim above `unverified` with no `source_id`.
2. **No invented taxonomy.** A feed can only use one of the 100 seeded category codes.
3. **No invented fitment.** The compatibility builder resolves brand, model and generation in the catalogue; anything it cannot resolve comes back as `unresolved` with the reason.
4. **Nothing is verified by a pipeline.** Every row the pipeline writes is `in_review`, and 0023 attaches `vdv_require_approval` to `product_categories` and `products`, so a plain insert that writes `verified` is refused. A row becomes `verified` only through `fn_approve_verified` (extended to the WP21 tables by 0023), with a reviewer, a reason and a confidence of 90-100; `approveFitment` is that call for a fitment.

## Running it

```bash
# validate the 100 categories with no database
pnpm --filter @gap/db exec tsx ../../scripts/parts/category-seeder.ts --dry-run

# write them
pnpm --filter @gap/db exec tsx ../../scripts/parts/category-seeder.ts

# a feed: see parts-importer.ts for the row shape
pnpm --filter @gap/db exec tsx ../../scripts/parts/parts-importer.ts --feed feed.json --dry-run
```

The 10,000-part run is WP44. This package ships the pipeline and its rules; the feed is what changes.
