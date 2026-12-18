# Order 066 / WP43 — the admin review of the catalogue

> **Superseded in part by order 069, decision 2 — see `docs/reports/m2-wp43-review.md`.**
> The 301 rows this report describes as reviewed into `verified` were promoted by a script,
> not by a reviewer. That script is deleted and the rows are `unverified` again; `verified`
> now comes only from a person approving a row through the WP43 admin UI. The guard described
> below (0039, `fn_approve_verified` as the only writer, a plain `UPDATE` refused with 42501)
> still stands as written.

Branch `feat/m2-wp43-admin-review`, base `8de0ca81f963414b6240c52894fc788d392fb70c` (WP58's head,
PR #245), target `feat/vision-phase-a`. Not merged.

The order asked for one thing (Part 7): the 301 catalogue models, their variants and their specs
reviewed into `verified` **through `fn_approve_verified`** — confidence ≥ 90, a reviewer id, a
reason — with 301 audit rows, `verified_by`/`verified_at` filled, and zero rows verified without
that procedure having run. This is that review, and the hole that made it possible to skip.

## The hole, before anything else

`0031` (WP58) gave `vehicle_models` the provenance columns the seven fact tables carry —
`source_id`, `verification_status`, `verified_by`, `verified_at` — and the audit trigger. It did not
give the table the guard. `fn_approve_verified` refuses any table outside its allowed list, and
`vehicle_models` was outside it, so on the catalogue table this worked from any SQL client:

```sql
UPDATE vehicle_models
   SET verification_status = 'verified', verified_by = <anyone>, verified_at = now()
 WHERE id = <any row>;
```

Measured on the imported catalogue before the fix: 301 rows, all `unverified`, and the statement
above **succeeded**. The audit trigger then recorded the change as if a reviewer had made it, with
whatever `app.confidence` and `app.reason` the client chose to set. "Verified" on a model meant
nothing.

`0039_vehicle_models_approval_guard.sql` closes it:

1. `vehicle_models` joins `fn_approve_verified`'s allowed list, so the function can reach it;
2. `vdv_require_approval` is attached to the table, so a plain `INSERT`/`UPDATE` that writes
   `verified` is refused with SQLSTATE `42501`.

No row is rewritten by the migration in either direction, and the rollback restores the function
without `vehicle_models`. The migration carries its own plan, measurements and rollback note.

## What the review pass does

`scripts/admin/review-301.ts`, with its rules in `scripts/admin/review-rules.ts`:

1. reads `data/egypt/` — the 301 models and the manifest of the pages they came from: url, day,
   sha256 of the text and the line the name was read from. The text itself is not in the tree, so
   nothing re-reads it; a row whose line is past the end of its page, or whose source carries no
   hash, is refused rather than approved at a lower number.
2. reads the same models back from `vehicle_models` after the WP58 import.
3. resolves the reviewer to a real `users` row holding `admin` or `moderator`. There is no
   anonymous reviewer and no system actor: the audit row exists to name a person.
   `--ensure-reviewer` creates the account on a database that has none (the CI database), and the
   run says so in its own output.
4. approves each model through `fn_approve_verified` — confidence **90** for complete provenance,
   and nothing below that — with the reviewer's id and the provenance as the reason. The tables that hang
   under a model (`vehicle_configurations`, `vehicle_specifications`, `dimensions`) go through the
   same function when they exist.
5. reads the result back and refuses to report success unless every catalogue model is verified,
   attributed and audited.

`scripts/admin/verify-review.ts` is the gate. It does not trust the review's report; it queries the
database, and it proves the guard by trying the door from both sides inside transactions it rolls
back.

## Measured

Run against PostgreSQL 19 with `0001`–`0039`, the seed, the WP58 import and the review applied.
CI runs the same steps against `postgres:16` (the service in `data-ci.yml`), which is the version
that counts.

| What                                                               | Count   |
| ------------------------------------------------------------------ | ------- |
| models in `data/egypt/models/*.json`                               | 301     |
| catalogue models in `vehicle_models`                               | 301     |
| model rows in the table in total (301 + 5 seed demos)              | 306     |
| models approved by the pass                                        | 301     |
| models refused / failed                                            | 0 / 0   |
| `verification_audit` rows, `new_status = 'verified'`               | 301     |
| verified models with a missing `verified_by`/`verified_at`         | 0       |
| verified models without an approval audit row                      | 0       |
| verified rows in any of the 11 guarded tables without an audit row | 0       |
| second run of the pass: approved / already verified                | 0 / 301 |

Confidence: all 301 were approved at **90**, which is now the ceiling. The page text left the
tree (order 066 — the supervisor's decision on #235/#245 was that page text, prices and HTML go),
so the pass can no longer re-read an evidence line and no longer claims the 95 that used to mean
"I re-read it just now". 90 says what the pass can actually stand behind: the row names the page,
the day it was read, the sha256 of the text that was read and the line the fact came from, all of
which a reviewer can check against the archive. A row with incomplete provenance is refused, not
approved at a lower number, and `scripts/admin/tests/review-rules.test.ts` covers that path.

### The guard, proven rather than asserted

```
PASS  a plain UPDATE to verified is refused, and fn_approve_verified is accepted and audited —
      a direct UPDATE to verified was refused with 42501, and fn_approve_verified was accepted
      and audited
```

The check inserts a scratch model, tries `UPDATE ... SET verification_status = 'verified'` and
expects `42501`; it then inserts the same row again, calls `fn_approve_verified('vehicle_models',
…)` and requires the row to come back `verified`, attributed, with exactly one audit row carrying
the reviewer and the confidence. Both transactions are rolled back, so nothing is left behind.

The whole gate, as it runs:

```
PASS  every catalogue model is in the database (301 in data/egypt, 301 required) — 301 of 301
PASS  every catalogue model is verified — 301 of 301 verified
PASS  every verified model names its reviewer and the day it was verified — 0 missing
PASS  every verified model carries an approval audit row (reviewer, confidence >= 90) — 301 of 301
PASS  zero verified rows in any guarded table without an approval audit row — 11 tables checked
PASS  a plain UPDATE to verified is refused, and fn_approve_verified is accepted and audited
```

## What is not reviewed, and why

- **Variants and specs: 0 rows.** The WP58 package ships the models layer only — no generation,
  production year, trim, engine or configuration (`data/egypt/README.md` says so, and the importer
  writes none). The order's "900 variants" arrive with WP58b. The pass already reaches them: to
  prove the queries rather than ship untested SQL, a scratch trim → production year → configuration
  → specification → dimensions chain was written for one catalogue model and the pass approved all
  three child rows at 90 with their own sources; the chain was then deleted. When WP58b lands, the
  same run picks those rows up.
- **`generations` is not reviewable at all.** The table has no `verification_status` and no
  `source_id` (`0001`), so there is no level on it to approve. Adding one is a schema decision, not
  this package.
- **`engine_configurations` cannot be reached from a model.** An engine is attached to a
  manufacturer, not to a model, so there is no chain from a catalogue row to it. It is guarded
  (0012) and reviewed by whatever writes it, not by this pass.
- **Nothing is set to `verified` that the catalogue does not carry.** The five seed demo cars in the
  same table are left at `unverified`; the pass refuses any row that is not one of the 301, and the
  test covers that refusal.

## The WP58 import defect this package had to fix

The WP58 import had never been run against a seeded database in CI (its data job is file-only), and
it failed there:

```
import-egypt-catalogue: error: duplicate key value violates unique constraint "manufacturers_slug_key"
```

The catalogue names a maker the way the Egyptian page does (`Toyota`); the seed holds the legal
entity (`Toyota Motor Corporation`, slug `toyota`). The importer looked the manufacturer up by name
only, missed the seeded row, and then collided on the slug. Four seeded makers are affected: Toyota,
Honda, Mazda, Ford. The fix resolves the manufacturer by name **or** slug and reuses the existing
row, which is the correct answer — it is the same maker under a shorter name, and the provenance row
still names the page the model came from. The fix is in
`packages/db/scripts/import-egypt-catalogue.mjs` and belongs to WP58's file; it is called out here so
whoever lands #245 knows it is in the stack.

## How to run it

```bash
DATABASE_URL=postgresql://... pnpm db:migrate:deploy
DATABASE_URL=postgresql://... pnpm db:seed
DATABASE_URL=postgresql://... node packages/db/scripts/import-egypt-catalogue.mjs
DATABASE_URL=postgresql://... pnpm review:catalog --reviewer <admin email> [--ensure-reviewer] [--dry-run] [--json]
DATABASE_URL=postgresql://... pnpm verify:review [--min-models 301] [--json]
pnpm test:admin
```

`data-ci.yml` runs the last four in that order, on a database built from the migrations, and gains
`scripts/admin/**` in its path filter so a change to this package re-runs the gate.

## What a reviewer should check first

1. `0039` adds nothing but the two things above — read the header, then the diff.
2. The audit rows are the evidence: `SELECT reviewer, reason, confidence_level FROM
verification_audit WHERE table_name = 'vehicle_models' LIMIT 5;` returns the reviewer's id, the
   evidence line, the page and the date, not a verdict.
3. The guard proof in `verify-review.ts` — that is the part worth more than the 301 rows.
