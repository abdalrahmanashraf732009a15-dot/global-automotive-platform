# Vehicle data verification (WP3)

Use PostgreSQL 16 with the repository migrations applied. Set `DATABASE_URL` explicitly. For score/report jobs, prefer a database role with `SELECT` only. Both CLIs open a repeatable-read, read-only transaction. Neither updates catalogue rows or the audit history.

```sh
pnpm --filter @gap/db exec tsx ../../scripts/vdv/verify-engine.ts
pnpm --filter @gap/db exec tsx ../../scripts/vdv/verify-engine.ts "$CONFIGURATION_ID"
pnpm --filter @gap/db exec tsx ../../scripts/vdv/verify-data.ts
pnpm --filter @gap/db exec tsx --test ../../scripts/vdv/verify-engine.test.ts
```

## Scoring

- A spec is one `specification_definitions` ID on the configuration. Matching needs at least two distinct `data_sources` IDs for the same typed value. Duplicate observations from one source do not count twice. Uncited and blank values cannot support a match. Comparison is exact in the definition's stored unit; there is no conversion, tolerance or guess.
- Confidence is `floor(100 * matched / total)`, or 0 when no specs are stored. The proposal is `verified` at 90 or above with no conflicting cited values, `possible` at 50 or above otherwise, and `unknown` below 50. Proposals do not change the row.
- `uq_vehicle_spec` allows one row per `(vehicle_configuration_id, definition_id)` and each row stores one `source_id`. Other configuration-level links or URLs do not prove a second citation for a specific value. The current DB reader therefore cannot prove corroboration. Add a separate design for per-spec evidence before enabling automatic writes. Do not weaken uniqueness, duplicate data or transfer a source from another variant to make scores green.
- The batch command scores up to 100 unverified configurations by default. A single-config run can inspect any existing configuration. The report separates attributed approvals, legacy verified rows without attribution, and missing audit confidence. Low confidence uses the newest audit row (`at DESC, id DESC`), not the worst historic score.

## Approvals

`VdvService.approveVerified()` is an internal API service method, not a public write route. It calls `public.fn_approve_verified`, which validates the table, reviewer and score, then updates an existing non-verified row. The database trigger only permits a promotion with a one-use approval context scoped to the backend, table and row. Client-set audit settings alone do not authorize it. The approval function sets the three local audit variables and clears them after success; PostgreSQL unwinds them if the statement fails. The existing audit remains append-only.

The two HTTP endpoints are JWT-protected reads. The audit endpoint returns at most 50 entries, newest first. Neither endpoint is publicly cacheable.

The app and migrations currently use a database owner role. Separate the migration owner and runtime writer in M2; grant `EXECUTE` on the approval routine only to trusted reviewers/callers, and do not grant access to its internal schema or allow runtime creation of objects in `public`. This package prevents direct application DML from promoting records. It does not claim to constrain a database owner or superuser who can change the rules, or to verify evidence for a reviewer who submits a score.
