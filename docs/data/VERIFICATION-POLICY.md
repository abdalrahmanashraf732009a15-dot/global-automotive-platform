# Verification policy: two independent publishers, or not confirmed

Status: **owner decision, 2026-12-09.** This page says what the rule is, where it is enforced,
and what a reader can check. It is written so that no one has to reconstruct the rule from the
code.

## The rule, in the owner's words

> - A manufacturer, or its official distributor in a market, counts as one publisher when both
>   belong to the same entity or group.
> - The second source must be genuinely independent of the first.
> - A government body or an accredited database may be used as an independent source, provided
>   the entity and the terms under which its data may be used are documented.
> - Data is not confirmed until two independent sources agree.
> - When two independent sources are not available, the value is kept in an incomplete-verification
>   state and is never presented as confirmed.
> - Keep a record for every value: the source, the reference URL, the market, the date accessed,
>   and the verification state.

## Where each sentence is enforced

| #   | Rule                                                                          | Database (migration 0021)                                                                                                                                                                                                         | Code                                                                                                             | Test                                                                  |
| --- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| 1   | manufacturer + its official distributor = one publisher                       | `publishers.group_key` is the unit of independence; `prepare_publisher()` refuses a distributor whose `group_key` differs from its manufacturer's, and refuses a distributor with no manufacturer                                 | `publisherProblem()` in `packages/db/src/verification/policy.ts`                                                 | `policy.test.ts` "rule 1", `0021-rules.test.ts` "rule 1"              |
| 2   | the second source is genuinely independent                                    | the rule counts `DISTINCT publisher_group_key`, never pages, hosts or claims; `uq_spec_claim_source` stops one source claiming twice                                                                                              | `independentPublishers()`                                                                                        | both files, "rule 2"                                                  |
| 3   | government body / accredited database, with entity and terms documented       | `publishers.kind`, `terms_url`, `terms_summary`, `terms_checked_at`, `ck_publishers_terms_documented`; `prepare_publisher()` refuses a blank `legal_name` and refuses one that shares a manufacturer's group                      | `publisherProblem()`                                                                                             | both files, "rule 3"                                                  |
| 4   | not confirmed until two independent sources agree                             | `assert_spec_verified_by_two_publishers()`: a caller cannot write `verified` without two agreeing groups and no disagreement; the database promotes a value itself when the second agreeing claim lands, and stamps `verified_at` | `confirmRefusal()`                                                                                               | both files, "rule 4"                                                  |
| 5   | otherwise incomplete, never presented as confirmed                            | `vehicle_specifications.verification_state` (`unverified` / `incomplete` / `conflicting` / `confirmed`), `ck_vspec_confirmed_means_verified`, `ck_vspec_confirmed_carries_verified_at`                                            | `verificationStateOf()`, `presentedAs()`, `importedValueVerification()`                                          | both files, "rule 5"                                                  |
| 6   | a record for every value: source, reference URL, market, date accessed, state | `spec_source_claims` with `data_source_id`, `reference_url`, `market_id`, `retrieved_at` all NOT NULL; `v_spec_verification_record` reads them back with the state; `v_spec_values_without_record` lists values with no record    | `ClaimRecord` type; `CLAIM_UPSERT_SQL` in `packages/db/src/dataset/claims.ts` is the statement the importer runs | `0021-rules.test.ts` "rule 6", including the importer's own statement |

## The publisher registry

A publisher is a row in `publishers`, not a URL host. Two things live there that a URL cannot
carry:

- **`group_key`**, the unit of independence. The Saudi Toyota importer (Abdul Latif Jameel) and
  Toyota Motor Corporation are two publishers with one `group_key`, so their pages count once.
  This is the whole of rule 1.
- **`kind`** and, for `government_body` and `accredited_database`, the terms columns. A
  government or accredited publisher is accepted only with `legal_name`, `terms_url`,
  `terms_summary` and `terms_checked_at`, and only in a group that no manufacturer holds.

The importer writes the registry from `packages/db/src/dataset/publishers.ts` before it writes
anything else. That file lists, per host, which publisher publishes it and the evidence the row
rests on (`data/PUBLISHER-OPERATOR.json` for the Saudi Toyota and Lexus sites). A host that is
not listed gets **no claim**: the value is imported, stays unverified, and the run reports the
host under `unregisteredSources` so the publisher can be registered deliberately. The importer
never derives a publisher from a hostname, because doing so would silently decide that
`toyota.com.sa` and `toyota.com` are two publishers.

Adding a publisher:

1. Add a row to `packages/db/src/dataset/publishers.ts` with `key`, `name`, `kind`, `groupKey`,
   `hosts` and `evidence`. For a distributor, add `manufacturerKey` and use the manufacturer's
   `groupKey`. For a government body or accredited database, add `legalName`, `termsUrl`,
   `termsSummary` and `termsCheckedAt`.
2. Run `pnpm --filter @gap/db test:dataset-import` (the registry is checked by the same rules the
   database enforces) and then re-run the import, which upserts the registry and fills the
   publisher on any source that has none.

## The states, and what a page may say

| `verification_state` | Meaning                                             | May be presented as confirmed |
| -------------------- | --------------------------------------------------- | ----------------------------- |
| `confirmed`          | two independent publishers agree, nothing disagrees | yes                           |
| `incomplete`         | exactly one independent publisher agrees            | no                            |
| `conflicting`        | a source disagrees with the stored value            | no                            |
| `unverified`         | no claim at all                                     | no                            |

`verification_status` stays the existing enum: `confirmed` is the only state that is `verified`.
The two columns are tied by a check constraint, so they cannot drift.

`publication_state` is separate (decision 2 of the same migration): a withheld value stays in the
row with its reason and review flag, and the read path filters it out. Withholding is not
deleting.

## Reading the record

```sql
-- every claim behind one model's values, with the five fields rule 6 asks for
SELECT r.field_code, r.source_name, r.reference_url, r.market_code, r.date_accessed,
       r.publisher_key, r.publisher_group_key, r.publisher_kind, r.agreement, r.verification_state
  FROM v_spec_verification_record r
  JOIN vehicle_configurations c ON c.id = r.vehicle_configuration_id
  JOIN trims t ON t.id = c.trim_id
  JOIN production_years py ON py.id = t.production_year_id
  JOIN generations g ON g.id = py.generation_id
  JOIN vehicle_models m ON m.id = g.model_id
 WHERE m.slug = 'toyota-corolla';

-- values that have no record at all (rule 6's gap; must be empty after an import)
SELECT * FROM v_spec_values_without_record;

-- how many published values are confirmed, incomplete, conflicting, unverified, per model
SELECT * FROM v_model_verification;
```

## What changed in behaviour

- The importer no longer writes `verified` for a value or a configuration. One source is one
  claim, so an imported value lands `unverified` / `incomplete` and a card that used to show a
  verified badge for single-source data no longer shows one. That is rule 4 applied to the
  existing data, not a side effect: nothing in the dataset has two independent publishers yet.
- The seeder writes `unverified` too. `0021` would refuse anything else, because the seeder's
  word is not a second publisher.
- Migration 0021 downgrades every row that already claimed `verified` with no claim behind it,
  records what each row was, and the down path restores them exactly.

## What is not enforced, and what is still open

- **Concurrency.** Two transactions recording the second claim at the same moment can both read
  "one publisher" and both pass. The rule is enforced per statement, not per transaction; a
  serializable isolation level or a row lock on the value is the fix, and it is not in this
  migration.
- **Corporate groups.** `group_key` can express that two brands belong to one corporate group
  (Audi and Skoda, for instance), but the repository holds no documented evidence for those
  groupings, so each brand is its own group today. Recording one is a decision with a source, not
  a code change.
- **Who confirms.** The database promotes a value when the evidence supports it; there is no
  reviewer step, no `verified_by`, and no UI that shows the difference between `incomplete` and
  `unverified` yet. The API exposes `verificationStatus` unchanged.
- **The full chain.** The schema tests run on PGlite against a cut-down schema, not on PostgreSQL
  16 with the real 0001-0020 chain and its extensions. The full-chain Up/Down/Up stays a CI item.
- **The import run itself.** The importer's claim writing is proved by running its own statement
  against the real tables, not by importing the committed dataset into a live database here.
