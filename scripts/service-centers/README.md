# Service centres (M2 WP21 order 056 WP45; extended by order 066 WP45b)

**43 rows: 43 real workshops**, each read from the brand's own page, and nothing else.
The supervisor removed the 90 layout placeholders on 16 Dec 2026 (PR #231): an entry that
is not a business does not belong in the catalogue, even labelled as one. WP45b extended the
list from 10 to 43 on 17 Dec 2026; the gap to the 100 the order asks for is below, with what
each brand publishes and what it would take to close it.

| File           | What it does                                                                                                                  |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `centers.ts`   | The 43 centres, the page each was read from, and the sentence the page used for every field the row carries.                  |
| `seeder.ts`    | Validates the list, writes it, then reads the table back and validates what it wrote. `--dry-run` validates with no database. |
| `validator.ts` | The rules, as functions: counts, markets, duplicates, quoted evidence, and the website's host.                                |

## What a row has to be

A centre names the exact page it was read from, the day it was read, and a note saying what
that page stated. Every value it carries - city, address, phone, website - is quoted back in
`pageStates`, and the validator refuses a value the quoted sentence does not contain.

## The 43 rows, by page

| Page                                                   | Rows | What the page marks them as                                 |
| ------------------------------------------------------ | ---- | ----------------------------------------------------------- |
| Toyota Egypt, locations (`toyota.com.eg/en/locations`) | 2    | care centres, hotline 16550, address from the branch detail |
| Kia Egypt, dealers (`kia.com.eg/dealers`)              | 12   | the table's own category: **Service Centers**               |
| Chery Egypt (GB Auto), find us (`chery-eg.com`)        | 18   | entries named `… SC`, and `(Authorized Service Center)`     |
| Mitsubishi Egypt (Diamond Motors), dealer locator      | 4    | dealer rows whose Services column includes **Service**      |
| BMW Egypt, dealer locator (`bmw-egypt.com`)            | 7    | centres with a **Service Center** section                   |

A row is only taken where the page says the place does service work. Kia's table separates
Service Centers from Spare parts outlets and Showrooms, and only the first is taken. Chery's
page names its service centres `SC` and its partners `Authorized Service Center`; its
showrooms, spare-parts shops and body shops are not taken. Mitsubishi's table lists Sales,
Spare Parts and Service per dealer, and only dealers listing Service are taken.

## What stayed NULL, and why

- **BMW city and phone.** The locator gives each centre's street and its service hours but
  names no city for most, and publishes one number for the network ("Hotline: 19269") rather
  than a number per centre. `BMW Center Alexandria` carries `Alexandria` because the centre's
  own name says so; the rest stay null.
- **Chery city.** The page gives a street address and a phone for each centre and no city
  column. A street that happens to sit in a governorate is not the page saying so.
- **Mitsubishi's Petro Group (Alexandria).** The row's phone cell mixes a sales number and
  three service numbers, and the address cell carries the service numbers too. One dialable
  number could not be read off it without choosing, so the centre is not in the list rather
  than in it with a phone the page does not cleanly state.
- **`website`** is the brand page that lists the centre, because no brand publishes a page
  per centre: Kia's and Toyota's per-branch URLs return 404.

## The gap: 43 of 100, and where the rest are

The order allows a documented gap, and this is it. Nothing below was added as a guess.

| Brand / page                                     | What exists on the page                             | In this file | Why not the rest                                                                                                                                                              |
| ------------------------------------------------ | --------------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Toyota Egypt locations                           | 17 branches + 59 authorised dealers                 | 2            | the page carries names only: no address, no phone, and the hotline 16550 does not appear in the page text at all                                                              |
| Kia Egypt dealers                                | 12 service centres                                  | 12           | complete                                                                                                                                                                      |
| Chery Egypt find us                              | 18 service / authorised service centres             | 18           | complete                                                                                                                                                                      |
| Mitsubishi Egypt dealer locator                  | 5 dealers listing Service                           | 4            | one row's phone cell mixes sales and service numbers (above)                                                                                                                  |
| BMW Egypt dealer locator                         | 7 centres with a Service Center                     | 7            | complete                                                                                                                                                                      |
| Nissan Egypt find-a-dealer                       | 44 centres ("44 مركز نيسان في جمهورية مصر العربية") | 0            | the list renders six cards at a time and the page's dealer data carries no address or phone; the numbers live behind a per-card interaction that could not be read for all 44 |
| Chevrolet Egypt find-a-dealer                    | a locator                                           | 0            | the page renders its dealer list in the browser; the fetched text is navigation only                                                                                          |
| MG Egypt locations                               | showrooms                                           | 0            | the page lists showrooms only; it marks no service centre                                                                                                                     |
| Suzuki, Renault, Peugeot Egypt                   | —                                                   | 0            | the locator URLs return no page (404 / network error); no readable source found                                                                                               |
| GB Auto after-sales (Hyundai, Haval, Changan, …) | 178 location cards                                  | 0            | the markup carries an opaque numeric brand id (102 cards carry none), so attributing a centre to a brand would be a guess                                                     |

Closing the gap needs one of two things, and both are decisions rather than more scraping:

1. an interactive read of Toyota's 74 branch details and Nissan's 44 cards, which is a
   browser session per brand and produces address and phone per centre;
2. the supervisor naming the public directories the order allows as a second source, since
   the official pages above do not publish a hundred.

## The Arabic city

The order asks for the city in Arabic. `service_centers` has one city column, and the
validator requires that column to be the page's own wording, so `city` holds what the page
prints (`Cairo`, `Giza`, `Alexandria`, `Asyut`, `New Cairo`). The Arabic city is carried at the
front of `name_ar` for every row (`القاهرة - مركز خدمة كيا المقطم`). Adding a `city_ar` column is a
schema change and needs a reserved migration number; it is flagged, not invented here.

## Placeholders

The table keeps `is_placeholder` and `ck_service_centers_placeholder` from 0022 - the schema
was not changed - but nothing writes such a row any more. A database that ran the earlier
seeder still holds the 90, and the seeder's read-back refuses to pass while it does:

```sql
DELETE FROM service_centers WHERE is_placeholder;
```

## How a row becomes verified

The seeder never writes `verified`. 0023 attaches `vdv_require_approval` to `service_centers`, so a
plain insert that claims that level is refused. The seeder writes `in_review`, and promotion is a
separate call to `fn_approve_verified` with a reviewer, a reason and a confidence of 90-100, which
also leaves a row in `verification_audit`:

```bash
# write the 43 rows (they land in_review)
pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts

# promote them through fn_approve_verified, as a reviewer
pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts --approve --actor <reviewer user id>
```

## Running it

```bash
pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts --dry-run
pnpm test:centers
```
