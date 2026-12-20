# Architecture decisions — M1 data foundation

The decisions the M1 data work rests on, in one place, with the evidence that carries each one.
This file is the log for `docs/architecture/`; the earlier stage decisions live in
[`docs/DECISIONS-STAGE-02.md`](../DECISIONS-STAGE-02.md) and [`docs/adr/`](../adr/), and they are
not repeated here.

Status vocabulary: **accepted** (in force, enforced somewhere), **recorded** (a documented choice
with no enforcement yet), **deferred** (decided against for now, with the reason).

Date: 2026-12-14. Base: `feat/vision-phase-a` at `1fc76717`.

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Status   | Enforced by / recorded in                                                                                                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | **PostgreSQL is the only read source for catalogue data.** No Algolia, Meilisearch or Elasticsearch, and no JSON file read at request time. Search is `pg_trgm` + `unaccent` in the database.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | accepted | `0011_search_functions.sql`; `scripts/ingestion/README.md`; no search client in the dependency tree                                              |
| D2  | **Every value has a source; `NULL` beats a guess.** A row with no citable source is refused, and a fact the source does not carry stays `NULL` instead of being filled from another market or another model.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | accepted | `data_sources.url NOT NULL UNIQUE` (`0010`); `source_id` on six verifiable tables; `validate-data.ts` checks 5 and 14                            |
| D3  | **A record is `verified` only through `fn_approve_verified`,** with a reviewer, a date, a reason and a confidence of **90–100**. `app.actor` is an annotation, never an identity.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | accepted | `0012_confidence_guard.sql`; `vdv_require_approval`; `ck_*_verified_fields`                                                                      |
| D4  | **`verification_audit` is append-only.** A correction is a new row; `UPDATE`, `DELETE` and `TRUNCATE` are refused.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | accepted | `verification_audit_append_only()` and its two triggers                                                                                          |
| D5  | **3D licences: CC0, CC-BY and an explicit commercial licence are allowed; CC-BY-SA, CC-BY-NC, CC-BY-ND, view-only, personal-use-only and unknown are refused outright.** Refusal is a drop, not a low score.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | accepted | `scripts/3d/licenses-check.ts` (WP7 branch)                                                                                                      |
| D6  | **A 3D model is eligible at 70/100**, scored on seven weighted criteria (interior 25, realism 20, licence 15, free 10, materials 5, render quality 10, generation match 15), with hard gates for watermarks, mesh defects, missing previews and models older than 10 years.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | accepted | `scripts/3d/compare-models.ts` (`TARGET_SCORE = 70`, `WEIGHT_TOTAL = 100`)                                                                       |
| D7  | **The reduction target measures achievable savings against geometry, excluding textures**, because textures must not be touched: `geometry = file_size − images_size`, `max_possible = 0.5 × geometry`, `target = 0.9 × max_possible`. Procedural models with no images are excluded, with the arithmetic recorded.                                                                                                                                                                                                                                                                                                                                                                                                                                                   | accepted | `scripts/3d/check_target.py`, `scripts/3d/artifacts_summary.py`                                                                                  |
| D8  | **Mercedes-Benz 3D is refused; the catalogue keeps its data and its name.** The four rights classes are decided independently.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | accepted | `BRAND_3D_REFUSED` in `scripts/3d/compare-models.ts`; [company-licensing.md](company-licensing.md)                                               |
| D9  | **Images and media: no Google Images, no Pinterest, no unlicensed file; every record carries source URL, licence type, attribution, retrieval date, licence link; CC BY-SA refused everywhere, not just published (data, OFL fonts excepted, ADR-0018); no AI image as a real model; no logo without permission.**                                                                                                                                                                                                                                                                                                                                                                                                                                                    | accepted | `tools/licenses/check-licenses.mjs`; `license_guard` triggers; [image-licensing.md](image-licensing.md)                                          |
| D10 | **Architecture documentation is generated from the migrated schema, not from memory or from a design document.** Where a number in an order disagrees with the schema, the schema's number is published and the difference is explained.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | accepted | [data-dictionary.md](data-dictionary.md): 65 tables and 132 foreign keys here, against the order's 64 and 126, which are the `0001`–`0009` state |
| D11 | **One database role for migrations, the API and tests is M2 debt.** So is per-spec multi-source provenance, `retrieved_at` on `asset_licenses`, and storing the upstream licence text.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | deferred | recorded in [verification-flow.md](verification-flow.md) §"What this does not do yet", [image-licensing.md](image-licensing.md) §8               |
| D12 | **Migration numbers are reserved in a register before they are written: `0013` = WP14 currencies, `0014` = WP15 contact_users, `0015` = WP17 outreach, `0016` = WP22 translations, `0017` = image cleanup, `0018` = CC-BY-SA enforcement. Any other branch that holds a `0013`+ file renumbers before review.**                                                                                                                                                                                                                                                                                                                                                                                                                                                       | accepted | [migrations-numbering.md](../migrations-numbering.md); `0013_currencies.sql`                                                                     |
| D14 | **The company registry and its outreach record are tables, and the database is read by the admin API.** `companies` mirrors `scripts/company/company-registry.ts` and `company_outreach` holds the touches and the one follow-up date per company; `0015` is the register's number for WP17. A follow-up carries no addressee and a touch cannot be dated ahead, so a plan cannot be read as a message. The seed is generated from the registry and `contact-log.json` and checked against both; no follow-up date is seeded, because the wait is the owner's decision.                                                                                                                                                                                               | accepted | `0015_outreach.sql`; `scripts/company/seed-data.test.ts`; `apps/api/src/admin/companies.controller.ts`                                           |
| D15 | **`manufacturers` carries its own provenance.** `0024` adds `source_id`, `verification_status`, `verified_by` and `verified_at` to the table and copies `source_id` out of the `audit_logs` rows WP19 wrote, so a manufacturer's source is a column that can be joined and enforced rather than a record in a side table. `fn_approve_verified` still covers only the seven fact tables, so nothing can mark a manufacturer verified through it; the status trigger records any direct change and `validate-all.ts` fails on a row that claims a level.                                                                                                                                                                                                               | accepted | `0024_manufacturers_provenance.sql`; `scripts/ingestion/validate-all.ts`; [../migrations-numbering.md](../migrations-numbering.md)               |
| D16 | **`verification_status` exception for user-generated tables.** `push_tokens`: no `verification_status` (user-generated, not sourced) · `notification_preferences`: no `verification_status` (user-generated) · Rule: every NEW table has `verification_status` UNLESS it's user-generated · Owner: Supervisor (16 Dec 2026).                                                                                                                                                                                                                                                                                                                                                                                                                                          | accepted | order 052 (16 Dec 2026); `0025_push_notifications.sql`                                                                                           |
| D17 | **Push notifications are opt-in per browser and per category, and the VAPID key pair lives in the environment.** A subscription is a row keyed by its push endpoint, not by the device: re-registering the same endpoint updates it and moves it to whoever is signed in on that browser. Keys (`p256dh`, `auth`) are stored because a payload cannot be encrypted without them and are never returned by the API. `product_news` defaults off while the three product categories default on; account and security notices are not a preference and are sent whatever the switches say. No VAPID keys means push is off, not broken: the key route answers `enabled: false` and the send path reports that it sent nothing. `0025` is the register's number for WP28. | accepted | `0025_push_notifications.sql`; `apps/api/src/push/`; `apps/api/test/push.spec.ts`                                                                |
| D18 | **Migration numbering policy.** Numbers are sequential and are reserved before they are written: `0017`–`0021` stay reserved (D12), and the five that follow belong to the work that wrote them — `0022` and `0023` to WP21 (parts and service centres, then verification for those tables), `0024` to the manufacturers provenance work (order 046 §6), `0025` to WP28 push notifications, `0026` to the manufacturers source rule (order 048). The register in [migrations-numbering.md](../migrations-numbering.md) is authoritative for which file holds which number.                                                                                                                                                                                            | recorded | Owner: Supervisor (16 Dec 2026); [../migrations-numbering.md](../migrations-numbering.md)                                                        |
| D19 | **A fitment names the page it was read from, and one fitment is one row.** `0028` gives `compatibility_records` `source_url` and `source_fetched_at`, refuses a level above `unverified` without a source, a page and a fetch day, and makes `(product_id, generation_id)` unique (with one partial index per scope, because PostgreSQL treats NULLs as distinct). The WP21 builder inserted `generation_id` and `production_year_id` together, which `ck_compat_exactly_one_scope` refuses, so no fitment could be written at all until this change; the generation is the scope, the model year is checked against the generation's own year range and recorded in the note. `0028` is the register's number for WP44.                                              | accepted | `0028_parts_expansion.sql`; `scripts/parts/compatibility-builder.ts`; [../reports/m2-wp44-parts-report.md](../reports/m2-wp44-parts-report.md)   |
| D20 | **The legacy seed rows are demoted, not re-verified.** `0027` returns every row that says `verified` with no `verified_by` and no `verified_at` in the four tables 0010 named to `unverified`, capturing the ids first and letting `verification_status_audit` write one attributed row per reverted row. Measured on postgres:16: 18 rows (5/5/4/4) on a database that ran the pre-0010 seed, 0 on a fresh build, where the seed already writes `unverified`. The down migration is a no-op by design.                                                                                                                                                                                                                                                               | accepted | `0027_seed_backfill.sql`; `verification_audit`; [../migrations-numbering.md](../migrations-numbering.md)                                         |
| D21 | **The figures the catalogue carried are columns, not a file.** `0041` adds `seats`, `doors` and `top_speed_kmh` to `vehicle_configurations`, beside the acceleration and the price a configuration already carries, and the import writes them from the snapshot with the document that states the figures as the row's `source_id`; `vehicle_models.segment` is filled from the same record. Moving the site onto the database had dropped all four, which is the loss order 062 sent back.                                                                                                                                                                                                                                                                          | accepted | `0041_vehicle_figures.sql`; `packages/db/scripts/import-cars-pass.mjs`; [../migrations-numbering.md](../migrations-numbering.md)                 |
| D13 | **The legal documents are drafts, not published policy.** `docs/legal/` holds terms, privacy, cookies and data deletion in English and Arabic, each opened by a DRAFT banner; the owner arranges the lawyer's review and signs them off.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | recorded | `tools/legal/check-legal.mjs`; `pnpm check:legal` in `quality`; [../legal/README.md](../legal/README.md)                                         |

## D10 in detail, because it is the one that changes how later work is checked

The order for this package said the schema holds **64 tables and 126 foreign keys**. The schema on
this branch holds **65 and 132**. Both numbers are right, for different states of the chain:

| Chain applied | Tables in `public` | Foreign keys |
| ------------- | -----------------: | -----------: |
| `0001`–`0009` |                 64 |          126 |
| `0001`–`0012` |                 65 |          132 |

`0010_schema_hardening.sql` adds `verification_audit` and six foreign keys. A dictionary written
from the order's numbers would have been wrong on the branch it documents, and wrong in the
direction that matters: it would have described a schema without the audit trail that the rest of
the verification flow depends on.

So the rule is: count from the database, publish that number, and explain the difference. The same
rule produced the finding recorded in [verification-flow.md](verification-flow.md): the scoring
engine's two-source rule cannot be satisfied against `uq_vehicle_spec` as it stands, which is a
schema design gap, not a scoring bug.

## D13 in detail, because a draft can be mistaken for a policy

`docs/legal/` is a working folder, not a published policy. Each of the eight files opens with a
banner saying, in its own language, that it is a draft, that it is not legal advice, that a lawyer
has to review it, and the date it was written. `tools/legal/check-legal.mjs` refuses a file without
that banner, a document that exists in one language only, and an index that does not link a file on
disk; it runs in the `quality` job as `pnpm check:legal`, with its own negative tests.

The drafts describe the product as the code shows it, not as the roadmap describes it: no public
account, no favourites or garage storage, no community, no checkout, no mail transport, no analytics.
Where a feature is planned and absent (self-service account deletion), the document says "planned,
not yet available". That is why the drafts can be checked against the repository at all.

Until that review happens, the published statement stays the `/privacy` and `/terms` copy in
`apps/web/messages/`, and a change to the code a document describes changes the document in the same
pull request. The owner is responsible for the legal review and for the answers the drafts leave
open: the list is in [../legal/README.md](../legal/README.md) §"What has to happen before any of this
is published", and the two facts that block publication first are the missing private contact
address and the retention periods only the owner can state.

## D14 in detail, because a unique index does not cover a NULL

`uq_trim_name` is `(production_year_id, name)` and a unique index does not treat two NULLs as equal,
so `trims` accepted a second NULL-name row for the same production year. The importer's lookup used
`name = $2`, which never matches a NULL either, so a second import of the frozen snapshot added four
cars on a fresh 0042 database. Migration `0044` adds the partial unique index
`uq_trim_name_null (production_year_id) WHERE name IS NULL`; the lookup fix (`IS NOT DISTINCT FROM`
plus a retry on unique_violation) is a separate change, because a rule enforced only in one caller's
SQL is not a rule. The migration refuses to apply over existing duplicates instead of choosing which
row to keep: merging two trims is a data decision, and their configurations, images and parts hang
off them.

## D15 in detail, because a structural match is not an identity

The importer recognised its own earlier work by re-deriving a row's whole structure: brand → model →
generation → market → production year → trim → engine → transmission → drivetrain. That is why a NULL
trim name produced four duplicate cars, and it leaves no way to ask whether a given record landed.
`0045` adds `source_system` and `source_record_id` on `vehicle_configurations` with a partial unique
index over the pair: identity is scoped by the catalogue, not global, and a row written before 0045
carries NULL rather than a guessed id. The importer looks the record up first, adopts a pre-0045 row
by structure once, and reports a second record that resolves to a row another record owns as
`duplicate_structure` instead of inserting it. The import itself runs in one transaction: a record the
database refuses rolls the whole run back and exits non-zero.

## D22 — a model is identified by its brand and its slug, and the references that followed

`vehicle_models.slug` carried a table-level `UNIQUE`, so a model name could exist once in the whole
catalogue. Renault and Dacia both sell a Duster; Seat and Cupra both a Leon. The importer looked a
model up by slug alone, so the second brand's record was handed the first brand's row and the car was
filed under the wrong brand: measured on the real snapshot, 105 model rows and one Duster (Renault)
before, 107 rows and two Dusters (Renault, Dacia) and two Leons (Seat, Cupra) after. `0046` replaces
the global unique with `UNIQUE (brand_id, slug)`; `uq_model_name` already said the same about the name.

Every reference to `vehicle_models.slug` this branch found, and what it does now. The first
version of this entry said every reference had been audited; that was wrong, and the review found the
one that had been missed (`scripts/ingestion/ingest-nhtsa.ts`). What is below is the list as it stands
after that fix, and the paragraph under the table says what is still not covered:

| Reference | Before 0046 | After 0046 |
| --- | --- | --- |
| `packages/db/scripts/import-cars-pass.mjs` `model()` | `ON CONFLICT (slug)`, lookup by slug alone | lookup by `(brand_id, slug)` or `(brand_id, name)`; insert `ON CONFLICT DO NOTHING`, then re-read inside the brand |
| `apps/api/src/vehicles/vehicles.service.ts` `?model=` | one brand's model per slug | every brand's model with that slug; `?make=` is what narrows it. Documented at the filter |
| `apps/web/src/lib/catalog.ts` `filterVehicles` | same | same rule, same comment; the client filter matches both brands |
| `apps/web/src/app/[locale]/search/page.tsx` model facets | map keyed by slug alone, so the second brand's model never entered it and two `<option>`s shared one React key | `buildFacets` moved to `apps/web/src/lib/facets.ts` and keyed by `makeSlug:modelSlug`; React keys carry the brand too |
| `ix_search_vehicle_models_doc` (0011) | trigram index over `name || slug` | unchanged: it is a search index, not an identity |
| `packages/db/src/seed.ts` | plain INSERT, so a second brand with one slug would have failed loudly | now lawful; no change needed |
| `scripts/ingestion/ingest-nhtsa.ts` `upsertModel` | `ON CONFLICT (slug)` and a fallback lookup by slug alone | `ON CONFLICT DO NOTHING` plus a lookup inside the brand; a conflict with no matching row now throws instead of attaching a car to another brand's model. Under 0046 the old target fails with 42P10 |

| `apps/api/test/vehicles-query.spec.ts` | no case for a slug two brands share | its own fixture: two brands, one `duster` slug, `?model=` returns both and `?make=` narrows to one |
| `packages/db/tests/constraint_tests.sql` fixture | one model | unchanged |
| `docs/architecture/data-dictionary.md` | lists `vehicle_models_slug_key` | the `vehicle_models` block was edited by hand to record `uq_model_slug_per_brand`; the repository has no known generator for this file, so nothing here asks for a regeneration |

Not audited, and not claimed to be: the mobile clients, any external consumer of the API's
`modelSlug` field, and the generated `db-types.ts` (types carry no uniqueness). A consumer that keys a
cache or a link on `modelSlug` alone is now ambiguous, and that would have to be found where it lives.

The refusal in the ingestion path is covered by a unit test on `pickExistingModel`, the helper that
throws when the read-back is empty. That is not an end-to-end collision test: no test on this branch
makes two writers race for one row in the ingestion path.

Two different collisions are in this work and they must not be read as one. The four
NULL-name trims (D14, §5) are a lookup and a constraint on `trims`: `NULL = NULL` is never
true, so every import added another unnamed trim — measured, trims 115 with 8 NULL names
before, 111 with 4 after. The Duster and Leon rows (§6) are model identity across brands: the same
measurement as the paragraph above, read from the model side. Fixing the trims does not fix the models and the reverse is also true; the
integration branch carries both.

`data-dictionary.md` was patched by hand, not regenerated: the repository has no known
generator for it, and the file says it was read out of a PostgreSQL 16.16 database up to
migration `0014`. Only the `vehicle_models` block was corrected for 0046. That is a record of
what was done, not an instruction to regenerate the file.

Two trees carry these changes and they are not the same tree. `integration/web-4-6-chip`
(`87007a34`) is the web composition — §4, the body-filter chip and §6's web side — and it
carries **0046 only**: no 0044 and no 0045. The order `0044 → 0045 → 0046` belongs to
`integration/import-fixes-0044-0046`, the cumulative migrations tree, and nowhere else.

What the migration does not do, in the two separate places it does not do it:

- the trims (§5): four configurations carry a NULL-name trim in the local import, and 0044 refuses to
  apply over a database that already holds such a pair rather than merging them. Deciding which trim a
  configuration belongs to is a data decision;
- the models (§6): re-running the importer after 0046 creates the Dacia and Cupra model rows, but a
  configuration already imported keeps the row it landed on, because nothing in the database says which
  brand a car belongs to. Moving it is a data decision too.

Nothing here says what a deployed catalogue currently holds. The figures in this entry were measured
on a local database built from the migration chain and the snapshot in the repository; the state of
any other database was not read for this work.

## What this log does not cover

- Product and design decisions (homepage bands, fonts, colours, Arabic copy) — those live in the
  design decision records, not here.
- Anything the owner has not decided. A decision that needs him is an open question, not a row in
  this table, and the placeholders in the docs above say so instead of guessing.
