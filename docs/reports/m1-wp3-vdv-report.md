# M1 WP3: Vehicle Data Verification

**Base:** `b143fddf79b65512c99a1801eb6820c561fa5da5` on `feat/vision-phase-a`

**Test database:** Disposable PostgreSQL 16.16; no shared database was modified.

## What changed

- `0012_confidence_guard.sql` prevents direct `INSERT` as verified and promotion by direct `UPDATE` on all seven verifiable tables. The only application write path is `VdvService.approveVerified()` calling `public.fn_approve_verified`. The routine accepts integers from 90 to 100 and consults the explicit seven-table allowlist. It records reviewer, time, reason and confidence via the existing audit trigger. Other status changes still use 0010's audit path. No legacy data was rewritten.
- `verify-engine.ts` calculates a proposal; `verify-data.ts` writes the [read-only report](data-verification-report.md). The report covers all seven verifiable tables and counts the other catalogue tables requested by Order 007 without pretending they have a verification enum. Low-confidence rows are listed only when their latest audit is non-null and below 50.
- `GET /vdv/configurations/:id` and `GET /vdv/configurations/:id/audit` require JWT authentication. Invalid UUIDs give 400 and missing configurations give 404. The audit trail caps responses at 50 entries.

## Real variant sample

The migrated repository seed has five configurations, not ten. WP2 adds models, not configurations. The [generated report](data-verification-report.md#variant-sample) shows all five available configurations (Mustang GT, Civic Type R Touring, CR-V LX AWD, MX-5 Miata Soft Top, GR86). All five were `unverified`, with an `unknown` proposal and score 0. The report takes up to ten when genuine rows become available. No new catalogue variants or specifications were manufactured to fill the sample.

## Local evidence

| Check                                                                      | Result                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database routine, confidence 89                                            | Rejected: `23514` (`check_violation`).                                                                                                                                                                                                    |
| Database routine, confidence NULL                                          | Rejected: `23514` (`check_violation`).                                                                                                                                                                                                    |
| Direct write with local audit settings missing, empty, or set to 89/90/100 | Rejected: `42501` (`insufficient_privilege`). Verified `INSERT` also rejected.                                                                                                                                                            |
| Routine, confidence 90                                                     | Accepted on a disposable test row; real test actor and audit row checked.                                                                                                                                                                 |
| Append-only audit                                                          | UPDATE, DELETE and TRUNCATE rejected; 0010 audit rules unchanged.                                                                                                                                                                         |
| DB regression gates                                                        | 87/87 constraints, five trigger mutations caught, seed and backup/restore passed, up/down/up fingerprint matched. A single 0012 rollback on a seeded database also matched the pre-0012 dump, except the runner’s own migration sequence. |
| Scoring tests                                                              | 4/4: includes duplicate source, no sources, contradiction, exactly 90% and 89.9%.                                                                                                                                                         |
| Report write safety                                                        | `READ ONLY` snapshot; identical PostgreSQL data dumps before and after generation (random pg_dump guard tokens excluded).                                                                                                                 |

The local API suite passed 153/153 tests in 19 suites; its lowest coverage measure was 87.39%. Dataset invariants passed. Hosted CI is tracked on the PR for the submitted head. No workflow, web build, axe or Admin e2e configuration was changed.

## Schema differences and follow-up

- The base uses NestJS, the `pg` driver and its own JWT guard, not Prisma, TypeORM or Passport. `vehicle_slot_options.id` is unique and not its primary key; the natural composite primary key is unchanged. Phase A's live public schema has 65 base tables excluding `pgmigrations`, including `verification_audit` from 0010. No new public catalogue table is created.
- The extra private relation `vdv_internal.approval_context` is transient at runtime (inserted and consumed synchronously in the same call) and carries no catalogue data. It lets the DB enforce the approval path without trusting caller-supplied session settings. Its contents are inaccessible to PUBLIC and the approval function also revokes PUBLIC execute. Generated DB types include the relation because the codegen role owns the database. Rollback removes the WP3 schema and routines, preserving 0010's tables, audit and data.
- PostgreSQL grants are not conditional on a row's new enum value. Revoking update on the entire status column would also block lawful non-verified transitions and would not protect against the owner. WP3 uses a DB guard instead; separating the migration and runtime credentials and controlling direct audit INSERT remain M2 work. A confidence value is an authorized review input, not standalone evidence of correctness.
- The only source slot in `vehicle_specifications` plus `uq_vehicle_spec` makes the multi-row Prisma example incompatible with the physical schema. The scoring CLI is deliberately proposal-only, and currently cannot promote by itself. Store real per-spec provenance in a separately approved design before enabling any automated approval.
- Migration numbers are sparse on this branch: Order 007 reserves `0011` for WP4 and `0012` for WP3. `migrate:up` uses `--check-order false`; a clean full chain must be rerun when both PRs are combined.
