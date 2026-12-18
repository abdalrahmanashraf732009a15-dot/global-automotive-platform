# M2 WP44b — ATE brake feed (step 1 of the catalogue expansion)

Branch `feat/m2-wp44b-ate-brakes`, stacked on `feat/m2-wp44-parts` (PR #232). Written 16 December 2026.

## What this is

Step 1 of the catalogue expansion the supervisor approved: the first non-NGK source, chosen for
Egyptian-market coverage rather than for count.

|                       |                                                                                                                                               |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Source                | ATE drum brakes catalogue 2026 (AUMOVIO Aftermarket / Continental)                                                                            |
| URL                   | <https://www.ate-brakes.com/media/6559/catalogue-ate-drum-brakes-trommelbremsen-2026.pdf>                                                     |
| Read                  | 2026-12-16                                                                                                                                    |
| Licence reading       | `proprietary-source`: facts recorded (part number, make, model series, model year, page), nothing redistributed, no page text or image copied |
| Application rows read | 15,796                                                                                                                                        |
| Products written      | **440** (348 brake shoes, 92 brake drums)                                                                                                     |
| Fitment claims        | **1,875**, across 590 model series and 43 makes, citing 485 printed pages                                                                     |

Makes with the most claims: Renault 144, Ford 138, Fiat 128, Opel 123, Peugeot 122, Toyota 112,
Vauxhall 105, Hyundai 88, Nissan 76, Mercedes-Benz 74. The Egyptian-market makes are at the top of
that list, which is why this catalogue and not the Bosch one.

## Why ATE and not the Bosch catalogues this started as

The supervisor's step 1 named the Bosch starters/alternators and gasoline-sensor catalogues. Both
were downloaded and read before anything was built, and both were rejected on Egypt coverage:

1. **Bosch starters/alternators (46 pp)** is the India edition — GST and HSN tax tables in the front
   matter — and its application rows name Tata, Tata Cummins and Tata Motors: Indian trucks and
   buses. The structure is good (Brand Name | Application | OE reference | Bosch part number), the
   vehicles are not cars Egyptians buy.
2. **Bosch gasoline sensors (221 pp)** is also the India edition, and it is a model-to-part list with
   no make column: rows read `A6 3.0 Multitronic 3.0 → 0 258 006 984`. 4,967 rows carry a part
   number and 792 are lambda/oxygen, but deriving the make from the model text would be a guess, so
   it can produce products and not honest fitments.
3. Bosch's regional download pages for `ae` and `za` return 404 and `gb` lists no catalogue PDFs;
   DENSO's downloadable SPGP catalogue is product identification only (60 pp, no application tables).

Filing the India rows would be the US-programme mistake in another flag: real data, wrong market, a
count that serves nobody in Egypt. The finding is recorded here so the next person does not spend the
same hours on it.

## What was left out, and why

| Left out                                    | Rows         | Why                                                                                                                                                                                                                                                                             |
| ------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Components the taxonomy has no category for | 10,192       | Handbrake cables (`Seilzug, Feststellbremse`), wheel cylinders (`Radbremszylinder`), accessory kits (`Zubehörsatz…`), `TopKit`, ABS rings, parking-brake actuators. The 100 part types are the supervisor's; a cable is not filed under "brake shoe" to make the number bigger. |
| Rows with no make above them                | 1,444        | These are the catalogue's product-list pages: a part number, a description and a list of makes, with no model header. There is no make in the same row group, so nothing is claimed for them — they are counted here instead of guessed.                                        |
| Repeat rows for the same fitment            | 2,285        | The catalogue prints one row per engine variant; a claim is one per part, make, model and first model year, so the repeats merge.                                                                                                                                               |
| Caliper and hydraulic catalogues            | not read     | ATE publishes both, and the 100 categories have no brake caliper and no master cylinder.                                                                                                                                                                                        |
| Wear parts 2017 (pads and discs)            | not read yet | The next document in this step, if the supervisor wants it: same layout, older edition, and it would add `brake-pad` and `brake-disc`. Every row would carry the 2017 edition in its citation.                                                                                  |

## How the rows were read

`scripts/parts/catalogue-ate.ts` reads the text `pdftotext -layout` extracts. The catalogue prints a
model header (`OPEL - ASTRA G CLASSIC Stufenheck (T98) 03/04→07/09`), then a component line
(`Bremsbackensatz`, `Bremstrommel`, …), then one row per engine version carrying the part number. The
make is on the header line and is read from it; it is never inferred from the model name.

One bug found and fixed while building: the header prints `MM/YY→MM/YY`, and the first version read
the month as the year, which dated every claim to 2001-2012 whatever the catalogue printed. The
regression is a test (`catalogue-ate.test.ts`, "reads the make, model, platform and years off the
model header").

## What is verified

- `pnpm validate:parts` — both feeds, 0 errors: every row cites a page of its document, every part
  number matches the shape that document prints, every category is one of the 100, no duplicate sku
  or fitment.
- `pnpm test:parts` — 41 tests, including the ATE layout fixture, the month/year regression, the
  unlinked count, the no-category exclusion and the invented-part-number refusal.
- Spot check against the document: printed page 404 prints `BMW - Z3 Coupe (E36) 04/97→06/03` and the
  row `M 239 06/01→06/03 → 12/02 03.0137-0150.2 650150`; the feed carries
  `ATE-03.0137-0150.2 / BMW / Z3 Coupe / 1997`.

**Not verified:** no database was reached from the sandbox this was built in, so the import has not
been run against Postgres here. `parts-importer.ts --dry-run` and `compatibility-builder.ts --dry-run`
are the checks that the rows pass the pipeline's own rules; the CI `Database` job is the check that
the branch's migrations and constraint suite stay green.

## What this adds to the catalogue

979 products and 9,135 fitment claims across both sources now, in two categories the site did not
have a single real row for before: `brake-shoe` (348) and `brake-drum` (92). The fitment claims are
still blocked from becoming `compatibility_records` for the same reason as NGK's: the vehicle
catalogue holds five models with a generation each, and these claims name 590 model series.

## The numbers, after the header fix (order 068)

Order 068 asked for 2,159 claims, 870 series, 45 makes and 513 pages. Those are the figures from
**before** the `Ë` fix, and the feed does not reproduce them — nor should it. The run below is the
catalogue as it is read now, from the same PDF (`catalogue-ate-drum-brakes-trommelbremsen-2026.pdf`,
987 pages, `pdftotext -layout`), with `parseAte` unchanged except for the two rules this order asked
for.

| Measure             | Order 068 |  Read now | Why they differ                                                                                                  |
| ------------------- | --------: | --------: | ---------------------------------------------------------------------------------------------------------------- |
| Claims              |     2,159 | **2,261** | `CITROËN` now reads as a header, so 149 rows that were silently given to the model above are claimed for Citroën |
| Series (vehicles)   |       870 |   **913** | the same 149 rows bring Citroën's series with them                                                               |
| Makes               |        45 |    **46** | `CITROËN` is the forty-sixth                                                                                     |
| Printed pages cited |       513 |   **523** | 496 pages for every other make plus 27 for Citroën (416–443), no overlap                                         |
| Pages in the PDF    |       513 |   **987** | 513 was never the PDF's page count; one of the 987 pages has no extractable text                                 |

Application rows parsed: **14,356**. Unmatched header-shaped lines: **0**. Rows with no model header
above them: **0**. The fix holds across the whole catalogue, not a sample.

The one figure that is not fully explained is 513 → 523: the Citroën block accounts for 27 pages and
everything else for 496, and those two add up to 523 with no overlap, but nothing in this tree says
which ten pages the older figure counted differently. It is stated as unexplained rather than
rounded into agreement.

### Rows whose year starts before their series (14)

The catalogue prints two windows per row: the years the part fits, and the years the model series
ran. Fourteen rows print a fitment year earlier than their series. They are **kept as printed and
flagged**, not corrected and not dropped — moving the year would invent a fact the page does not
state:

```json
"year_conflict": true,
"year_conflict_reason": "the row prints 2012, the model series starts 2014 (printed page 934)"
```

They collapse to **ten claims** after the feed's own `sku|brand|model` dedupe. Every flagged row, by
the page it is printed on: 571 (INFINITI JX, 2011 vs 2012, two part numbers), 670 (EVO VIII FQ-400,
2003 vs 2004; EVO X FQ440, 2008 vs 2014), 691 (NISSAN PULSAR, 2012 vs 2014, two part numbers), 934
(VW LOAD UP!, 2012 vs 2014, three part numbers). Two application rows print no row year at all and
are dated by their series; they are not flagged because there is nothing to compare.

### The Citroën block and the Chrysler rows

Printed pages 416–463 carry `CITROËN`, `DACIA`, `DAEWOO` and `DAIHATSU`. The Citroën rows in the feed
sit on pages 416–443 and are all attributed to `CITROËN`; nothing on those pages is filed under
Chrysler any more.

The sixteen `CHRYSLER` rows are on printed pages **413–415**, and they are the catalogue's own
Chrysler pages: 300C, 300C Touring, CROSSFIRE, CROSSFIRE Roadster, PT CRUISER (and Cabriolet, Combi
Van), SEBRING (and Cabriolet), VOYAGER / GRAND VOYAGER IV, VOYAGER IV and YPSILON. The Chrysler
Ypsilon on page 415 is not the mis-attribution: Chrysler sold the Lancia Ypsilon rebadged, and the
catalogue lists Lancia's own Ypsilon separately on pages 599–600.
