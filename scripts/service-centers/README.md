# Service centres (M2 WP21, order 056 WP45)

10 rows: **10 real workshops**, each read from the brand's own page, and nothing else.
The supervisor removed the 90 layout placeholders on 16 Dec 2026 (PR #231): an entry that
is not a business does not belong in the catalogue, even labelled as one.

| File           | What it does                                                                                                                  |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `centers.ts`   | The 10 centres, the page each was read from, and the sentence the page used for every field the row carries.                  |
| `seeder.ts`    | Validates the list, writes it, then reads the table back and validates what it wrote. `--dry-run` validates with no database. |
| `validator.ts` | The rules, as functions: counts, markets, duplicates, quoted evidence, and the website's host.                                |

## What a row has to be

A centre names the exact page it was read from, the day it was read, and a note saying what
that page stated. Every value it carries - city, address, phone, website - is quoted back in
`pageStates`, and the validator refuses a value the quoted sentence does not contain. Ten
rows qualify today, from four pages:

- Toyota Egypt, locations page - El Abaseya and Sheikh Zayed care centres, hotline 16550
- Kia Egypt, dealer locator - Roxy Heliopolis, Kattameya, Sheikh Zayed service centres, hotline 19542
- BMW Egypt, dealer locator - Kattameya, Almaza and Abo Rawash centres with service hours
- Mitsubishi Egypt (Diamond Motors), dealer locator - Abo Rawash and Maadi, service listed

What those pages do not publish, the rows leave `NULL`: the BMW locator names no city for a
centre and publishes only the network hotline 19269, so those three rows carry neither a city
nor a phone rather than a guess. `website` is the brand page that lists the centre, because
no brand publishes a page per centre.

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
# write the 10 rows (they land in_review)
pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts

# promote them through fn_approve_verified, as a reviewer
pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts --approve --actor <reviewer user id>
```

## Running it

```bash
pnpm --filter @gap/db exec tsx ../../scripts/service-centers/seeder.ts --dry-run
pnpm test:centers
```
