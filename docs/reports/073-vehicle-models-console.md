# Order 073 — `vehicle_models` in the admin review console

The catalogue's 301 model rows can now be reviewed by a person in the console the same way every
other verified record is: one row at a time, by a signed-in admin or moderator, with a reason.

## What changed

| File                                           | Change                                                                                                                                                                                                                                      |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api/src/admin/allowed-tables.ts`         | `vehicle_models` joins `REVIEW_TABLES` (11 → 12) and `REVIEW_TABLE_SPECS` as a `verification` row, labelled `<brand> <model>`. `VERIFICATION_TABLES` goes from seven to eight.                                                              |
| `apps/api/src/admin/admin.controller.ts`       | No change needed: `GET /admin/review/:table`, `POST /admin/review/:table/:id/approve`, `/reject` and `/bulk-approve` are generic over the table list and validate the name through `isReviewTable()`. They now answer for `vehicle_models`. |
| `apps/web/src/app/[locale]/admin/sections.tsx` | `vehicle_models` joins the audit trail's table filter. The review and bulk dropdowns read `/admin/review/summary`, which loops the same list, so the tab appears without a second list to keep in step.                                     |
| `apps/web/messages/en.json`, `ar.json`         | `review.tables.vehicle_models` — "Catalogue models" / "موديلات الكتالوج".                                                                                                                                                                   |

**No new migration.** `0039_vehicle_models_approval_guard.sql` already put `vehicle_models` in
`fn_approve_verified`'s allowed list and attached `vdv_require_approval` to the table, so the
function can promote a model row and a plain `UPDATE` to `verified` is still refused with `42501`.
The register in `docs/migrations-numbering.md` is untouched.

## How a model becomes `verified`

1. The import writes all 301 rows `unverified` (`packages/db/scripts/import-egypt-catalogue.mjs`).
2. An admin opens **Review → Catalogue models**, picks a row, writes the reason and approves it.
3. `admin.service.applyApproval()` calls `public.fn_approve_verified('vehicle_models', id, confidence, reviewer, reason)`
   behind the admin session, the reason rule and the confidence rule.
4. The function writes `verified_by`, `verified_at` and one `verification_audit` row.

The `system-bootstrap@vision.internal` actor cannot do this (see
`docs/reports/m2-wp43-review.md` and ADR-0022): `scripts/admin/verification-policy.ts` allows it
`asset_licenses` only, and `scripts/admin/verify-review.ts` refuses a verified row it approved on
any other table — `vehicle_models` included.

## One thing the order should know

`POST /admin/review/:table/bulk-approve` **exists** in this console (it is not something the
catalogue work added): it approves a list of ids through the same `fn_approve_verified` path, with
the same actor, reason and audit row per id. Adding `vehicle_models` to the table list makes that
endpoint answer for catalogue models as well. Nothing here calls it; the one-by-one review above
is the path this document describes. If bulk approval must not be possible for `vehicle_models`,
that is a one-line exclusion in `VERIFICATION_TABLES`, and it is the owner's call, not this
branch's.

## How it is checked

- `pnpm verify:review` (CI, `data-ci.yml`) proves the guard from the outside on a real database:
  a plain `UPDATE` to `verified` refused with `42501`, the function's path accepted and audited
  inside a rolled-back transaction, and zero catalogue rows verified.
- `pnpm test:admin` runs `scripts/admin/tests/verification-policy.test.ts`, the four rules the gate
  rests on: the bootstrap actor refused on `vehicle_models`, a person allowed on `vehicle_models`,
  the bootstrap actor allowed on `asset_licenses`, and the bootstrap actor refused on every other
  guarded table.
