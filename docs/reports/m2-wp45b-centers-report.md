# Order 066 / WP45b — the service centres, 10 to 100

Branch `feat/m2-wp45b-centers-100`, base branch `feat/vision-phase-a`, base commit
`b56d5383416004260c69a719f166313e7caac1db`. The reviewed head was `7411ebba61552f11eace923488da75e7bee77d08`; the review fixes sit on
top of it.

**Merged 2026-12-19.** PR #261 merged the review branch into `feat/vision-phase-a` as
`84b6e87613f631df06312e5b1715f9b93c7dce6e` (tree `5f53925b576ea479b90a25f530b970aa0a6a5873`), from branch head
`3962ffb233232ffce14c34043d724c99b401c133`. The WP45b files on the merged head are identical to the reviewed
branch. Post-merge audit and open findings: [`wp45b-post-merge-audit-step-1.md`](./wp45b-post-merge-audit-step-1.md).

The order asked for 100 real service centres instead of 10, from the brands' own pages, written
`in_review` with `source_id`, `source_url`, a phone and a city, no placeholders, no invented numbers,
and a documented gap where 100 is not reachable from real sources.

**100 real centres are in the list and 0 are placeholders. 62 rows carry every requested field and
38 carry at least one explained null. The gap is 38, not 57.**

These numbers are `audit.ts` output on this head, not a restatement:

```text
$ pnpm --filter @gap/db exec tsx ../../scripts/service-centers/audit.ts
total 100   complete 62   incomplete 38   placeholders 0
coverage: address 98 · phone 92 · city 99 · openingHours 66
```

## What this file used to say

An earlier version of this report described the 43-row intermediate package (`10 -> 43`, gap 57) and
named `ff24615` as the base. That state is superseded: the catalog has been at 100 rows since commit
`e7069c7`, and the base of this PR is `b56d5383416004260c69a719f166313e7caac1db`. The 43-row figures are kept nowhere as current
numbers; the live report, with the per-row gap table, is
[`scripts/service-centers/README.md`](../../scripts/service-centers/README.md).

## Where the remaining 38 rows stand

The per-row list, with the reason for every null, is the `Every missing field` table in
`scripts/service-centers/README.md`; it matches the `missing` block of `audit.ts` row for row (38 rows, same
names and same reasons, re-checked on the merged head). It is maintained by hand, so it can drift; the tool
output is the reference. In summary: 18 Toyota rows, 7 Kia, 2 Chery, 1 Mitsubishi, 4 Opel and 2 Honda rows have no
published hours on an official page, and 2 rows have no published phone, 2 no address and 1 no city.

## Arabic

`city_ar` carries a readable Arabic city for 97 of the 100 rows, each with an Arabic-language source
recorded in `WP45B_CITY_AR`; the three that stay null are named in the README with the reason.
`name_ar` is filled only from an Arabic-language page of the brand itself, and the README lists the
rows that stay null.

## Provenance

Three of the six commits on this branch are authored `Instinct Agent <agent@instinct.com>`: the data
commit `e7069c7` and the two documentation commits. They were produced by an assistant working under
the owner's instruction, not typed by the owner; authorship was not rewritten. The README records
the same fact for the reviewer and the owner.
