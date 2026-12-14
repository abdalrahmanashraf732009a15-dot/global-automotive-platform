# Architecture decisions — M1 data foundation

The decisions the M1 data work rests on, in one place, with the evidence that carries each one.
This file is the log for `docs/architecture/`; the earlier stage decisions live in
[`docs/DECISIONS-STAGE-02.md`](../DECISIONS-STAGE-02.md) and [`docs/adr/`](../adr/), and they are
not repeated here.

Status vocabulary: **accepted** (in force, enforced somewhere), **recorded** (a documented choice
with no enforcement yet), **deferred** (decided against for now, with the reason).

Date: 2026-12-14. Base: `feat/vision-phase-a` at `1fc76717`.

| #   | Decision                                                                                                                                                                                                                                                                                                            | Status   | Enforced by / recorded in                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | **PostgreSQL is the only read source for catalogue data.** No Algolia, Meilisearch or Elasticsearch, and no JSON file read at request time. Search is `pg_trgm` + `unaccent` in the database.                                                                                                                       | accepted | `0011_search_functions.sql`; `scripts/ingestion/README.md`; no search client in the dependency tree                                              |
| D2  | **Every value has a source; `NULL` beats a guess.** A row with no citable source is refused, and a fact the source does not carry stays `NULL` instead of being filled from another market or another model.                                                                                                        | accepted | `data_sources.url NOT NULL UNIQUE` (`0010`); `source_id` on six verifiable tables; `validate-data.ts` checks 5 and 14                            |
| D3  | **A record is `verified` only through `fn_approve_verified`,** with a reviewer, a date, a reason and a confidence of **90–100**. `app.actor` is an annotation, never an identity.                                                                                                                                   | accepted | `0012_confidence_guard.sql`; `vdv_require_approval`; `ck_*_verified_fields`                                                                      |
| D4  | **`verification_audit` is append-only.** A correction is a new row; `UPDATE`, `DELETE` and `TRUNCATE` are refused.                                                                                                                                                                                                  | accepted | `verification_audit_append_only()` and its two triggers                                                                                          |
| D5  | **3D licences: CC0, CC-BY and an explicit commercial licence are allowed; CC-BY-SA, CC-BY-NC, CC-BY-ND, view-only, personal-use-only and unknown are refused outright.** Refusal is a drop, not a low score.                                                                                                        | accepted | `scripts/3d/licenses-check.ts` (WP7 branch)                                                                                                      |
| D6  | **A 3D model is eligible at 70/100**, scored on seven weighted criteria (interior 25, realism 20, licence 15, free 10, materials 5, render quality 10, generation match 15), with hard gates for watermarks, mesh defects, missing previews and models older than 10 years.                                         | accepted | `scripts/3d/compare-models.ts` (`TARGET_SCORE = 70`, `WEIGHT_TOTAL = 100`)                                                                       |
| D7  | **The reduction target measures achievable savings against geometry, excluding textures**, because textures must not be touched: `geometry = file_size − images_size`, `max_possible = 0.5 × geometry`, `target = 0.9 × max_possible`. Procedural models with no images are excluded, with the arithmetic recorded. | accepted | `scripts/3d/check_target.py`, `scripts/3d/artifacts_summary.py`                                                                                  |
| D8  | **Mercedes-Benz 3D is refused; the catalogue keeps its data and its name.** The four rights classes are decided independently.                                                                                                                                                                                      | accepted | `BRAND_3D_REFUSED` in `scripts/3d/compare-models.ts`; [company-licensing.md](company-licensing.md)                                               |
| D9  | **Images and media: no Google Images, no Pinterest, no unlicensed file; every record carries source URL, licence type, attribution, retrieval date, licence link; CC BY-SA refused everywhere, not just published (data, OFL fonts excepted, ADR-0018); no AI image as a real model; no logo without permission.**  | accepted | `tools/licenses/check-licenses.mjs`; `license_guard` triggers; [image-licensing.md](image-licensing.md)                                          |
| D10 | **Architecture documentation is generated from the migrated schema, not from memory or from a design document.** Where a number in an order disagrees with the schema, the schema's number is published and the difference is explained.                                                                            | accepted | [data-dictionary.md](data-dictionary.md): 65 tables and 132 foreign keys here, against the order's 64 and 126, which are the `0001`–`0009` state |
| D11 | **One database role for migrations, the API and tests is M2 debt.** So is per-spec multi-source provenance, `retrieved_at` on `asset_licenses`, and storing the upstream licence text.                                                                                                                              | deferred | recorded in [verification-flow.md](verification-flow.md) §"What this does not do yet", [image-licensing.md](image-licensing.md) §8               |
| D12 | **Migration numbers are reserved in a register before they are written: `0013` = WP14 currencies, `0014` = WP15 contact_users, `0015` = WP17 outreach, `0016` = WP22 translations, `0017` = image cleanup, `0018` = CC-BY-SA enforcement. Any other branch that holds a `0013`+ file renumbers before review.**     | accepted | [migrations-numbering.md](../migrations-numbering.md); `0013_currencies.sql`                                                                     |
| D13 | **The legal documents are drafts, not published policy.** `docs/legal/` holds terms, privacy, cookies and data deletion in English and Arabic, each opened by a DRAFT banner; the owner arranges the lawyer's review and signs them off.                                                                            | recorded | `tools/legal/check-legal.mjs`; `pnpm check:legal` in `quality`; [../legal/README.md](../legal/README.md)                                         |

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

## What this log does not cover

- Product and design decisions (homepage bands, fonts, colours, Arabic copy) — those live in the
  design decision records, not here.
- Anything the owner has not decided. A decision that needs him is an open question, not a row in
  this table, and the placeholders in the docs above say so instead of guessing.
