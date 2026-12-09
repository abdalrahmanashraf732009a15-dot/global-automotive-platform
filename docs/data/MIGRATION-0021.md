# 0021 catalogue absence and verification: what it is, where it sits, how it was proved

|                                    |                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Migration ID                       | **0021** (`packages/db/migrations/0021_catalogue_absence_verification_two_sources.sql`)                                                                                                                                                                                                                                                         |
| Chain position                     | after 0001-0016 (catalogue branch), 0017 (#99), 0018/0019 (#124), 0020 (#126). No number is reused and no existing file is edited.                                                                                                                                                                                                              |
| Depends on                         | 0001 (data_sources, users, markets, specification_definitions, vehicle_specifications, vehicle_configurations, trims, production_years, generations, vehicle_models), 0006 (`spec_value_state`, `trims.trim_kind`, `production_years.model_year` nullable, `ck_vspec_state_matches_value`), 0003 (spec-block uniqueness: reused, not redefined) |
| Dropped from the draft, on purpose | section 5 `spec_absences` + `assert_value_xor_absence` and its two triggers; section 6 `identity_hash` on four tables, its four triggers and its copy of `assert_spec_block_unique`; section 7 `trims.is_model_level`. Header of the file says so in one place.                                                                                 |

> **Delivery note.** This branch carries one commit that adds its own name to
> `on.push.branches` in `.github/workflows/ci.yml`, so the database and importer jobs run against
> postgres:16 for this migration (the workflow a push uses is the one in the branch). It is
> `b88d71cf`, marked TEMPORARY in the file, it changes no code, and it must be removed when the
> branch is merged.

## What changed in this revision (2026-12-09, the owner's two decisions)

The first version of this patch had one column, `data_sources.publisher_key`, as the whole
publisher model. That could not express the owner's first rule: a manufacturer and its official
distributor in a market have to count as **one** publisher when they belong to the same entity or
group, and a government body or an accredited database has to be registrable as its own publisher
**with its terms**. A bare key cannot say any of that. So:

| Was                                              | Is now                                                                                                                                  | Why                                                                                                                                                                                                 |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data_sources.publisher_key varchar(120)`        | `publishers` table, and `data_sources.publisher_id`                                                                                     | the registry records the organisation, its `group_key` (the unit of independence), its `kind`, its manufacturer, its market and, for a government body or accredited database, the documented terms |
| the rule counted `DISTINCT publisher_key`        | it counts `DISTINCT publisher_group_key`                                                                                                | rule 1: two publishers in one group are one publisher                                                                                                                                               |
| claims carried source, quoted line, date         | claims also carry `market_id` and `reference_url`, both NOT NULL                                                                        | rule 6 names the market and the reference URL, not only the source and the date                                                                                                                     |
| `verification_status` only                       | plus `verification_state` (`unverified` / `incomplete` / `conflicting` / `confirmed`)                                                   | rule 5 names the incomplete state, so it is stored rather than remembered                                                                                                                           |
| a caller wrote `verified`                        | the database confirms a value itself when two independent publishers agree, and refuses a caller that writes `verified` on its own word | rule 4: confirmation is a function of the evidence, not of the caller                                                                                                                               |
| two views for completeness, one for verification | plus `v_spec_verification_record` (rule 6's record) and `v_spec_values_without_record` (rule 6's gap)                                   | the record the rule asks for, and a query that shows where it is missing                                                                                                                            |

## Tables and objects

| Object                                        | Change                                                                                                                                                                                                                                                                                                                                               | Rollback                                          |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `publishers` (new)                            | the registry: `publisher_key`, `name`, `legal_name`, `kind`, `group_key`, `manufacturer_id`, `market_id`, `terms_url`, `terms_summary`, `terms_checked_at`, `terms_checked_by`; `ck_publishers_terms_documented`; `ck_publishers_distributor_names_its_manufacturer`; `prepare_publisher()` trigger                                                  | `DROP TABLE`                                      |
| `data_sources`                                | `+ publisher_id` (FK `publishers`), `ix_data_sources_publisher_id`                                                                                                                                                                                                                                                                                   | index and column dropped                          |
| `spec_source_claims` (new)                    | one row per source per value: `publisher_id`, `publisher_key`, `publisher_group_key` (all three copied by trigger), `market_id`, `reference_url`, `retrieved_at`, claimed value, quoted line, `agreement`; unique (specification_id, data_source_id); three checks                                                                                   | `DROP TABLE`                                      |
| `vehicle_specifications`                      | `+ publication_state`, `withheld_reason`, `withheld_review_flag`, `withheld_at`, `verified_at`, `verification_state`; `ck_vspec_withheld_needs_a_reason`; `ck_vspec_published_carries_no_withhold`; `ck_vspec_confirmed_means_verified`; `ck_vspec_confirmed_carries_verified_at`; partial index `ix_vspec_published`; `ix_vspec_verification_state` | constraints, indexes and columns dropped          |
| `spec_verification_downgrades` (new)          | audit of every row this migration changed from `verified` to `unverified`, with the status it had                                                                                                                                                                                                                                                    | statuses restored from it, then the table dropped |
| `configuration_verification_downgrades` (new) | the same record for `vehicle_configurations`, because the catalogue card reads that column and not the value rows                                                                                                                                                                                                                                    | statuses restored from it, then the table dropped |
| Functions + triggers                          | `prepare_publisher`, `prepare_spec_source_claim`, `assert_spec_verified_by_two_publishers`, `assert_verified_spec_keeps_evidence` and their three triggers                                                                                                                                                                                           | triggers then functions dropped                   |
| Views (new)                                   | `v_configuration_completeness`, `v_model_completeness`, `v_model_verification`, `v_spec_verification_record`, `v_spec_values_without_record`; absence buckets follow 0006's `value_state`                                                                                                                                                            | `DROP VIEW`                                       |
| Types (new)                                   | `absence_reason`, `publication_state`, `claim_agreement`, `publisher_kind`, `spec_verification_state`                                                                                                                                                                                                                                                | `DROP TYPE`                                       |

Data changes: two, both recorded before they are made so the down path restores them. The first is
the downgrade of value rows that claimed `verified` with no claim behind them; the second is the
same downgrade on `vehicle_configurations`, because the card a visitor reads shows the
configuration's status, not the values'. The checks and triggers are created after the downgrade,
because the rule would refuse the downgrade it is meant to make.

**A configuration's state is computed from nothing for now.** Until the owner sets the rule that
derives it from the values under it (all of them confirmed? most of them?), the only state a
configuration may hold is `unverified`: 0021 takes `verified` away from every configuration, and the
importer writes `unverified` on insert and on update. So no car is presented as confirmed, which is
rule 5 held on the surface a visitor actually sees, not only on the value rows behind it.

## What was tested, and where

**Where:** PGlite 0.6.3, which reports **PostgreSQL 16 on wasm**, against a **cut-down schema**
(`packages/db/src/verification/fixtures/pre-0021.sql`): the real `CREATE TABLE` / `CREATE TYPE`
statements for the ten tables 0021 touches, copied out of 0001 with 0006's `value_state`,
`evidence`, `retrieved_at`, `ck_vspec_state_matches_value`, nullable `model_year`, `trim_kind`, and
the columns 0021 never reads left out. **It is not PostgreSQL 16 with the full 0001-0020 chain, and
PGlite has no extensions** (pg_trgm, citext and pgcrypto all fail there), so nothing here exercises
the trigram or case-insensitive parts of the real schema. The full-chain Up/Down/Up on a real
PostgreSQL 16 stays an open item for CI.

**Commands, and their results:**

| Command                                   | Result                                                                        |
| ----------------------------------------- | ----------------------------------------------------------------------------- |
| `pnpm --filter @gap/db test:verification` | **54 tests, 54 pass, 0 fail** (34 schema rules, 20 policy)                    |
| `pnpm --filter @gap/db test`              | **101 tests, 101 pass, 0 fail** (row-plan 36, batch 11, policy 20, schema 34) |
| `pnpm --filter @gap/db typecheck`         | clean                                                                         |
| `pnpm typecheck` (whole workspace)        | clean                                                                         |
| `pnpm check:licenses`                     | PASS (the new dev dependency, `@electric-sql/pglite`, is Apache-2.0)          |

**What the 33 schema tests prove, in order** (up, the rules, down, up again):

_Structure._ A row that claimed `verified` before the migration is recorded in the audit table and
becomes `unverified` with `verified_at` cleared, and so does a configuration that claimed it; the five views exist; the down path restores the
status, drops the five tables/columns and the two types, and applying the migration again
downgrades again.

_Rule 1._ A distributor that shares its manufacturer's group is accepted; a distributor in a group
of its own is refused with "count as one publisher, so they share one group"; a distributor that
names no manufacturer is refused; a manufacturer site and a distributor site with two claims leave
the value `incomplete`, and `verified` is refused with "1 independent publisher(s) agree"; the
claim copies the publisher key and group from the source, not from the caller.

_Rule 2._ Two publishers in different groups confirm a value and the database stamps `verified_at`;
two sources of one publisher do not; a disagreeing claim leaves the value `conflicting` and
unconfirmed.

_Rule 3._ A government body without terms is refused by `ck_publishers_terms_documented`; one
without a documented entity is refused by the trigger; one that shares a manufacturer's group is
refused as not independent; a documented accredited database is accepted and confirms a value
together with the manufacturer.

_Rule 4._ `verified` is refused on one claim ("decision 1 requires two independent publishers to
agree"), refused with no claim at all ("0 independent publisher(s) agree"), granted automatically
when the second independent claim lands, refused for a claim marked agreeing that carries a
different figure, and refused when a confirmed value would lose its second claim.

_Rule 5._ One source is stored `incomplete` / `unverified` with `verified_at` NULL; no source is
`unverified`; an incomplete value counts as `single_source` and not as `verified` in
`v_configuration_completeness`; a withheld value stays stored with its reason and cannot lose it.

_Rule 6._ A claim with no reference URL, no date accessed or no market is refused (each with its
own message); a claim from a source with no registered publisher is refused with "cannot count
under decision 1"; the five fields read back in one row of `v_spec_verification_record`; a value
with no claim appears in `v_spec_values_without_record` and stops appearing once a claim exists;
the importer's own `CLAIM_UPSERT_SQL` writes a claim the database accepts and reads back correctly.

_The registry._ The importer's `PUBLISHERS` config breaks none of the rules in code, and every row
of it is accepted by the database in write order (manufacturers before distributors), with Toyota,
Lexus and their two Saudi importers landing in one group of four.

**Proved in CI, on real PostgreSQL 16** (run #599, `7d6242a8`, database and importer jobs):
migrations 0001-0021 applied to an empty database, the 112 constraint tests, the rollback test, the
seed, a pg_dump/pg_restore round trip, the schema-type drift check, the importer's own scratch-database
tests, and the committed catalogue imported twice through its manifests with zero rejections.

## What the importer's own report caught, after the run was already green

The importer job prints `valueWithoutRecord` for every batch: values written with no claim behind
them. Run 48321184512 (`2862a8c6`) imported the catalogue with zero rejections and `valueWithoutRecord`
**213 + 449 = 662**, plus eight `unregisteredSources` entries, all of them
`en.nissan-saudiarabia.com`, `en.nissan.com.eg` and `en.nissan-dubai.com`. The registry listed the
bare domains; the dataset cites the English pages under the language subdomain, and the lookup
matches a host exactly. So every Nissan value imported with no claim, which under rule 4 can never
be confirmed, and the job did not fail: it asserts `rejected == 0`, not `valueWithoutRecord == 0`.

Fixed by registering the three `en.*` hosts under the same `nissan` publisher (same organisation,
same group, so rule 1 is unchanged), and guarded by a test that walks `data/vehicles/**` and fails
when any cited source host is not in the registry. The test fails without the fix, on exactly those
URLs, and passes with it. That gap is why the registry and the committed dataset are now checked
against each other rather than each on its own.

Proved on postgres:16, run #48322070986 (`e183ce1b`), importer job: `valueWithoutRecord` **0** and
`unregisteredSources` **[]** for all three batches, `rejected` 0, and the second import `inserted`
0, where the same job on 48321184512 reported 213 + 449 and eight unregistered sources.

The Lighthouse gate's LCP reading is unstable, for two different reasons, and neither is a page
defect.

- **The home page: the same element, a worse projection.** The LCP element is the same 29 KB hero
  image with `fetchpriority=high` in every run, and the readings that spiked came with a **faster**
  observed paint (179 ms observed LCP against 782 ms in the readings that passed). `/ar` read
  `[1440.6, 1436.8, 1436.4, 2639.3, 2639.5]` on 48322070986 (3 of 5, FAIL) and
  `[1440.5, 1440.3, 2646.2, 1444.3, 1438.3]` on 48323912579 (4 of 5, PASS), and `/en` took the same
  single spike in that second run (`2723.4, 1441.6, 1441.9, 1444.6, 1441.8`). The page painted
  faster and the simulated figure got worse: the movement is in the model.
- **A list page: the candidate itself changes.** On `/ar/cars` (run 48328071892) the LCP element in
  the three readings that passed is the page heading `h1` (146 ms render delay, ~0.6-0.8 s
  simulated), and in the two that failed it is a card title `ul.grid > li > a.card > h2` 729 px down
  the page (365-454 ms render delay, ~2.9-3.0 s simulated): readings
  `[3021.5, 610.7, 2868.2, 661.2, 805.1]`, median 805 against the 2500 ms limit, 3 of 5. No image is
  involved, nothing loads late, and all five readings painted between 0.15 s and 0.51 s observed.

In both cases the median never approaches the limit, and every job ran on its own runner with the
Lighthouse step alone in its job. The instability is in the measurement tool's choice of LCP
candidate and in its mobile projection, not in the assets. Fixing it is a gate-policy decision for
the repository owner (more readings, judge the median, or measure the observed paint), not a code
change: shrinking a card would only hand the candidate to another element.

**Not tested:** the migration runner itself (`node-pg-migrate`), ordering against 0017-0020, the
real 0001-0020 chain on PostgreSQL 16, any real catalogue data, the API and web read paths, and
concurrency on the rules (two transactions recording the second claim at the same moment can both
pass; the draft's write-skew note still stands).
