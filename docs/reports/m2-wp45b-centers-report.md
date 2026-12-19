# Order 066 / WP45b — the service centres, 10 → 43

Branch `feat/m2-wp45b-centers-100`, base `ff2461525bccde20f13fc22391f34ca2a6533c27` (the WP45 branch,
PR #231, which carries the 10 real centres), target `feat/vision-phase-a`. Not merged.

The order asked for 100 real service centres instead of 10, from the brands' own pages, written
`in_review` with `source_id`, `source_url`, a phone and a city, no placeholders, no invented
numbers — and, if 100 is not reachable from real sources, a documented gap.

**43 real centres are in the list. The gap to 100 is 57, and the table below says exactly where
those 57 are and why they are not here.**

## What changed

|                         | before | after                           |
| ----------------------- | ------ | ------------------------------- |
| rows                    | 10     | 43                              |
| placeholders            | 0      | 0                               |
| pages cited             | 4      | 5 (Chery Egypt / GB Auto added) |
| rows marked `in_review` | 10     | 43                              |
| rows marked `verified`  | 0      | 0                               |

The 33 new rows come from four pages, read on **2026-12-17**:

- **Kia Egypt dealer locator** (`https://www.kia.com.eg/dealers`), 9 new rows. The page's own
  table has a category column, and only rows in the **Service Centers** category are taken —
  its Spare parts outlets and Showrooms are not service centres and are not in the list. The
  three Kia rows that were already in the file are the other three service centres on the
  same table, so all 12 are now in.
- **Chery Egypt "Find us"** (`https://www.chery-eg.com/en/find_us`), 18 new rows. GB Auto
  marks service centres `… SC` and partners `(Authorized Service Center)`; both are taken,
  and the page's showrooms, spare-parts shops and body shops are not.
- **Mitsubishi Egypt dealer locator** (`https://www.mitsubishimotors-eg.com/en/buy/dealer-locator`),
  2 new rows (Point Avenue, and CIG on the Cairo–Ismailia road). Only dealers whose Services
  column includes **Service** are taken.
- **BMW Egypt dealer locator** (`https://www.bmw-egypt.com/en/topics/fascination-bmw/dealer-locator.html`),
  4 new rows (Motor City, Glory Square, Alexandria, North Coast). Only centres with a
  **Service Center** section are taken.

Every row carries the page's own wording for each field it fills, in `pageStates`, and
`pnpm test:centers` refuses a value the quoted sentence does not contain. 11 tests, all green.

## The gap: 43 of 100

| Brand / page                                                                          | Exists on the page                                                | In the file | Why not the rest                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Toyota Egypt locations                                                                | 17 branches + 59 authorised dealers                               | 2           | the page carries names only — no address, no phone, and the hotline 16550 does not appear in the page text at all                                                                                  |
| Kia Egypt dealers                                                                     | 12 service centres                                                | 12          | complete                                                                                                                                                                                           |
| Chery Egypt find us                                                                   | 18 service / authorised service centres                           | 18          | complete                                                                                                                                                                                           |
| Mitsubishi Egypt dealer locator                                                       | 5 dealers listing Service                                         | 4           | one row's phone cell mixes a sales number and three service numbers with the address; one dialable number cannot be read off it without choosing                                                   |
| BMW Egypt dealer locator                                                              | 7 centres with a Service Center                                   | 7           | complete                                                                                                                                                                                           |
| Nissan Egypt find-a-dealer                                                            | 44 centres (the page says "44 مركز نيسان في جمهورية مصر العربية") | 0           | the list renders six cards at a time; the page's dealer data (44 entries) carries a name, a point and a type, no address or phone, and the phone only appears after opening each card individually |
| Chevrolet Egypt find-a-dealer                                                         | a locator                                                         | 0           | the dealer list is rendered in the browser; the fetched text is navigation only                                                                                                                    |
| MG Egypt locations                                                                    | showrooms                                                         | 0           | the page lists showrooms only and marks no service centre                                                                                                                                          |
| Suzuki, Renault, Peugeot Egypt                                                        | —                                                                 | 0           | the locator URLs return no page (404 or network error); no readable official source found                                                                                                          |
| GB Auto after-sales (Hyundai, Haval, Changan, Genesis, Deepal, Li Auto, Mazda, iCAUR) | 178 location cards                                                | 0           | the markup carries an opaque numeric brand id, and 102 of the 178 cards carry none at all, so attributing a centre to a brand there would be a guess                                               |

Closing the gap is one of two decisions, not more scraping:

1. **an interactive read** of Toyota's 74 branch details and Nissan's 44 cards — a browser
   session per brand, which produces an address and a phone per centre;
2. **the supervisor naming the public directories** the order allows as a second source,
   because the official pages above do not publish a hundred service centres.

I did not take directory aggregators on my own initiative: the order forbids unverified
numbers, and an aggregator's phone number is not the brand's page saying it.

## The Arabic city — a flagged gap, not an invented column

The order asks for the city in Arabic. `service_centers` has one `city` column, and the
validator requires that column to be the page's own wording, so it holds what the page prints
(`Cairo`, `Giza`, `Alexandria`, `Asyut`, `New Cairo`). The Arabic city is carried at the front
of `name_ar` on every row (`القاهرة - مركز خدمة كيا المقطم`).

Adding a `city_ar` column is a schema change and needs a reserved migration number. That is a
decision for the supervisor, so it is flagged here rather than invented: 43 rows now carry the
Arabic city in `name_ar` and the page's own wording in `city`.

## What the seeder does, measured

```
centres: 43 sourced, 0 placeholders
wrote 43 sourced centres (in_review)
read back: the table matches what was written
```

```
 verification_status | count
---------------------+-------
 in_review           |    43
(1 row)

 placeholders | total
--------------+-------
            0 |    43
```

Run against PostgreSQL 19 with `0001`–`0039`, the seed, the WP58 import, the WP43 review and
this seeder applied. Nothing is written `verified`: promotion is a separate call to
`fn_approve_verified` with a reviewer, a reason and a confidence of 90–100, and the guard on
the table refuses a plain insert that claims the level.

## How to run it

```bash
DATABASE_URL=postgresql://... pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts --dry-run
DATABASE_URL=postgresql://... pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts
pnpm test:centers
```
