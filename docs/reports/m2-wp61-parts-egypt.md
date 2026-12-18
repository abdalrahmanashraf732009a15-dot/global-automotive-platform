# WP61 — the parts catalogue for the Egyptian models

Order 060 Part G, order 068 §4.2, order 073. This is what the package does, what it measured, and
what it deliberately did not do.

## What it adds

Two feeds read from the ATE wear-parts catalogue (`ate_k24-f_verschleissteile_wear-parts_2017_01.pdf`,
1,726 printed pages, `pdftotext -layout`), on top of the drum-brake feeds WP44b built:

| Feed                                              | Contents                                                                              |
| ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `scripts/parts/feeds/ate-2017-wear-products.json` | 3,448 products: pads, shoes, discs, drums and the wear indicators the taxonomy covers |
| `scripts/parts/feeds/ate-2017-wear-fitments.json` | 13,933 fitment claims across 1,250 model series and 47 makes                          |

`catalogue-ate-wear.ts` reads the catalogue with the same shape as `catalogue-ate.ts`: a model header
carries the make and the series years, an engine row carries the years that row fits, and a part
number is claimed only for the row it is printed on. `--check` reports that the committed feeds match
the catalogue, so the files in the tree are reproducible from the PDF.

## The dating question, measured

Order 068 §4.2.1 asked for claims to be dated by the year the engine row prints rather than by the
series header, and put the size of the problem at 4,581 of 14,535 rows (31.5%). Measured on the feeds
as they stand:

| Feed                 |     Claims | Row year before series start |    Share |
| -------------------- | ---------: | ---------------------------: | -------: |
| ATE drum brakes 2026 |      2,261 |                            5 |     0.2% |
| ATE wear 2017        |     13,933 |                          447 |     3.2% |
| **Total**            | **16,194** |                      **452** | **2.8%** |

Two things explain the gap, and neither is a missing fix:

1. **The wear importer already dated by the row year.** `catalogue-ate-wear.ts` has done so since the
   feed was built, and says it in the code: a claim is dated by the years its own row prints, and
   when a row prints no date the note says the claim fell back to the series start.
2. **The rest is the catalogue's own arithmetic.** In 452 claims the catalogue prints a fitment year
   earlier than the series it sits under (a part that fits a model from 2015 under a series that
   starts in 2020). That is source data, not a parsing bug.

Those 452 are kept as printed and flagged, never corrected:

```json
"year_conflict": true,
"year_conflict_reason": "the row prints 2015, the model series starts 2020 (printed page 41)"
```

A corrected year would put a number on the row that the page does not state. `catalogue-ate-wear.test.ts`
holds the behaviour: a fixture whose header says 2020 and whose rows print 2015 and 2016 must come out
with the row years, both flagged, and a reason naming both years and the page.

## The taxonomy: four categories asked for, one that can be added

Order 068 §4.2.2 asks for four more brake categories — caliper, hose, master cylinder, booster — and
`EXPECTED_CATEGORIES = 104`. The taxonomy is at 100, and its own rule is that every category names the
English Wikipedia article and the Arabic article it was read from; `category-seeder.ts` refuses a row
without both.

Checked against the two Wikipedias on 2026-12-18:

| Category        | English article                                                                 | Arabic article                                                            |
| --------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Brake caliper   | `Brake_caliper`                                                                 | none — no `ar` langlink, and `ملقط الفرامل` / `ملقط المكابح` do not exist |
| Brake hose      | **no article** (`Brake_hose` is missing; `Brake_line` exists, no `ar` langlink) | none                                                                      |
| Master cylinder | `Master_cylinder`                                                               | `مضخة الفرامل`                                                            |
| Brake booster   | `Vacuum_servo`                                                                  | none — no `ar` langlink, and `معزز الفرامل` / `مضخم الفرامل` do not exist |

So one of the four can be added under the rule as it stands, and three cannot without inventing an
Arabic article title — which would be a source that does not exist. That is the open decision: relax
the rule for these three (an Arabic name written here, marked as a name and not an article), or add
only `brake-master-cylinder` and leave `EXPECTED_CATEGORIES` at 101.

Until that is settled the count stays at 100 and the seeder keeps refusing a 101st row.

## No migration

WP61 changes feed generation only. The branch carries no `0030` file and needs none; the 0030 in the
original title was removed per order 068 §4.2.3.
