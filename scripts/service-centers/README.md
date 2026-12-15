# Service centres (M2 WP21)

100 rows: **10 real workshops**, each read from the brand's own page, and **90 labelled placeholders**.

| File           | What it does                                                                                                                  |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `centers.ts`   | The 10 verified centres and the 90 placeholders, with the page each verified row came from.                                   |
| `seeder.ts`    | Validates the list, writes it, then reads the table back and validates what it wrote. `--dry-run` validates with no database. |
| `validator.ts` | The rules, as functions: counts, markets, duplicates, and the two promises the table makes.                                   |

## What separates a verified centre from a placeholder

A **verified** centre names the exact page it was read from, the day it was read, the day it was checked and a note saying what that page stated. The table's check refuses `verified` without all four. Ten rows qualify today, from four pages:

- Toyota Egypt, locations page - El Abaseya and Sheikh Zayed care centres, hotline 16550
- Kia Egypt, dealer locator - Roxy Heliopolis, Kattameya, Sheikh Zayed service centres, hotline 19542
- BMW Egypt, dealer locator - Kattameya, Almaza and Abu Rawash centres with service hours
- Mitsubishi Egypt (Diamond Motors), dealer locator - Abu Rawash and Maadi, service listed

What those pages do not publish, the rows leave `NULL`: Toyota and BMW do not give a street number for most branches, so `address` is null there rather than guessed. `phone` is the hotline the page publishes; it is null where the page publishes none.

A **placeholder** is not a business. It carries a market, a city, and nothing else: no address, no phone, no coordinates. `is_placeholder` is true and the table's check makes that a promise, not a label: a placeholder can never be `verified` and can never hold contact data. The 90 exist so the map and the list have something to lay out before the outreach work in a later package fills them.

## Running it

```bash
pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts --dry-run
pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts
```
