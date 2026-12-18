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

## The taxonomy: four brake categories, 100 → 104

Order 068 §4.2.2 asks for four more brake categories and `EXPECTED_CATEGORIES = 104`. The rule this
taxonomy has always kept is that every category rests on a real source, and it used to spell that as
"an English article and its Arabic counterpart". Checked against both Wikipedias on 2026-12-18, three
of the four have no Arabic article at all, and `Brake_hose` does not exist in English either.

The rule is now the one it was always meant to be: **one real English article, a display name in both
languages, and an honest label on where the Arabic name came from.** An Arabic article is optional;
when it is missing, the row says `nameSource: 'translated'` and the name is a display name written
here, never an article title that does not exist.

| Category               | English article                                                                                                                   | Arabic article                                             | Arabic display name | Name source  |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------- | ------------ |
| Brake calipers         | [Brake caliper](https://en.wikipedia.org/wiki/Brake_caliper)                                                                      | none exists                                                | ملقط الفرامل        | `translated` |
| Brake hoses            | [Brake line](https://en.wikipedia.org/wiki/Brake_line) — the article covers hoses as part of the line, not as a dedicated article | none exists                                                | خرطوم الفرامل       | `translated` |
| Brake master cylinders | [Master cylinder](https://en.wikipedia.org/wiki/Master_cylinder)                                                                  | [مضخة الفرامل](https://ar.wikipedia.org/wiki/مضخة_الفرامل) | مضخة الفرامل        | `wikipedia`  |
| Brake boosters         | [Vacuum servo](https://en.wikipedia.org/wiki/Vacuum_servo)                                                                        | none exists                                                | معزز الفرامل        | `translated` |

`category-seeder.ts` enforces the split rather than trusting the table: a row with no Arabic article
must be marked `translated`, and a row that names an Arabic article must be marked `wikipedia`.
`category-seeder.test.ts` holds both halves — a written name called an article is refused, and an
article called a translation is refused. The display names also live in `apps/web/messages/en.json`
and `ar.json` under `partsCategories`, each carrying the same `nameSource` label, so what a visitor
reads and what the seeder accepts are the same four names.

## Scope: a global classification, an Egyptian shelf

Order 060 decision 6 splits the two halves of this package:

- **Classification is global.** A part number is read once, from the catalogue, and filed under one of
  the 104 categories whatever market it will be sold in. Nothing in `scripts/parts/` filters by market:
  the feeds, the taxonomy and the importer are the same for every country.
- **The visitor sees the Egyptian models only.** A fitment claim becomes visible when its model is one
  the Egyptian market sells; the same claim stays in the database for the other markets.

**The Egypt / non-Egypt claim counts are not in this report, and I did not invent them.** The market a
model belongs to is a row in `markets`, reached through `production_years.market_id`; there is no list
of Egyptian models in this repository to count against, and this sandbox has no database. The count is
one query — the claims joined to `production_years` and `markets` where the market is Egypt — and it
belongs in this section once someone can run it. Stating a number I could not run would be the exact
thing this report exists to avoid.

## No migration

WP61 changes feed generation only. The branch carries no `0030` file and needs none; the 0030 in the
original title was removed per order 068 §4.2.3.
