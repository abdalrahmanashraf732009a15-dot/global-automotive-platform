# WP43 — the 301 catalogue rows go back to `unverified` (order 069, decision 2)

**State: `verified` means a person read the row. A script is not a person.**
The Egyptian catalogue's 301 model rows were promoted to `verified` by a script, not by a
reviewer. That promotion is withdrawn: the rows are `unverified` again, and the only writer
that can set `verified` is `fn_approve_verified`, reached from the WP43 admin UI by a signed-in
admin or moderator.

## What was wrong

`scripts/admin/review-301.ts` (`pnpm review:catalog`) read `data/egypt/`, resolved "a reviewer"
from the `users` table, and approved **every** catalogue model through `fn_approve_verified` at
confidence 90 or 95. `data-ci.yml` ran it on every push:

```
- run: pnpm review:catalog --reviewer review@vision.internal --ensure-reviewer
```

The database was therefore in a state where 301 of 301 rows said `verified`, `verified_by` held
a machine account, and every row carried an approval audit row. Every mechanical check passed,
and the result still meant the opposite of what the column claims: nobody had read the pages.
The guard from `0039` was working — a plain `UPDATE` to `verified` is refused with `42501` —
but the function it points to was being called in a loop by a script, which the guard cannot
see and was never meant to judge.

## What changed

1. **`scripts/admin/review-301.ts` is deleted**, with its `review:catalog` entry in
   `package.json` and the `data-ci.yml` step that ran it. Nothing bulk-approves catalogue rows
   any more.
2. **The 301 rows are `unverified`.** `packages/db/scripts/import-egypt-catalogue.mjs` has
   always written `verification_status = 'unverified'` (0031's default) and still does; with the
   review pass gone, that is the level the rows keep. The catalogue files under
   `data/egypt/models/*.json` carry no level at all — a file row is evidence, not a verdict.
3. **The gate no longer trusts the import, and it no longer requires the count to be zero.**
   `scripts/admin/verify-review.ts` checks, against the database:
   - every catalogue model has a `vehicle_models` row (301 or more);
   - a row written without naming a status lands `unverified`, so the import path cannot claim
     `verified` (order 069 decision 2). The number of verified rows is reported, not judged: a
     reviewer approving the first model from the console used to fail the gate, which is the
     defect the WP43 fix closed;
   - no verified row is without `verified_by` and `verified_at`;
   - every verified row that does exist carries an approval audit row with a reviewer and a
     confidence of at least 90;
   - no verified row in any of the eleven guarded tables is unattributed;
   - the proof, inside a transaction that is rolled back: a plain
     `UPDATE ... SET verification_status = 'verified'` on a scratch row is refused with
     `SQLSTATE 42501`, and the same row through `fn_approve_verified` is accepted and audited.
4. **The human path is the only path.** `apps/api/src/admin/admin.service.ts` calls
   `public.fn_approve_verified(table, id, confidence, reviewer_id, reason)` for one row or a
   bulk selection, behind the admin session, the reason, and the confidence rule. The review
   screens are `apps/web/src/app/[locale]/admin/` (quality dashboard and moderation tabs). A
   row moves to `verified` when a person approves it there, and the audit row names that person.

## What this does not change

- The guard itself (`packages/db/migrations/0039_vehicle_models_approval_guard.sql`) is
  untouched: `vehicle_models` stays in `fn_approve_verified`'s allowed list, and the direct
  `UPDATE` stays refused.
- The import, the dataset, the evidence lines and the manifest are untouched.
- No row is deleted and no level is lowered on a row a person had verified. The rows this
  document is about were never reviewed by a person.

## Consequence, stated plainly

The catalogue ships with **301 `unverified` models**. That is the honest state until a human
review happens. Any count of "verified models" for this catalogue is **0** until then, and the
WP43 admin UI is where it becomes something else.

Superseded by this note: `docs/reports/m2-wp43-review-report.md`, which describes the script
pass as the review.
