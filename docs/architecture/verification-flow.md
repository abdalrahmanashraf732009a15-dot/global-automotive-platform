# Verification flow — unverified → in_review → verified

How a catalogue row earns the word "verified", what the database enforces, what it only records,
and where the enforcement is still thin. Everything below is read from the migrations on
`feat/vision-phase-a` (`0001`–`0012`) and from the code that writes to them; the numbers were
counted on a fresh PostgreSQL 16.16 database with no seed.

Two migrations own this flow:

| Migration                   | What it adds                                                                                                                                                     |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0010_schema_hardening.sql` | `verification_audit`, the status trigger on the seven tables, the attribution columns and the `verified` checks                                                  |
| `0012_confidence_guard.sql` | `vdv_require_approval`, `fn_approve_verified`, and the private `vdv_internal.approval_context` that makes an approval impossible to fake from a plain SQL client |

## The five states

`verification_status` is an enum in `public` with **five** values, not three:

| Value        | What it says                        | What the database requires to write it                                                                                                          |
| ------------ | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `unverified` | nobody has looked at this row       | nothing; it is the column default                                                                                                               |
| `in_review`  | a reviewer has it in hand           | nothing beyond the audit trigger logging the change                                                                                             |
| `verified`   | a person checked it against sources | `verified_by` and `verified_at` set (`ck_*_verified_fields`), and on the seven tables in the next section, a call through `fn_approve_verified` |
| `rejected`   | a reviewer refused it               | nothing beyond the audit trigger                                                                                                                |
| `deprecated` | it was true and no longer is        | nothing beyond the audit trigger                                                                                                                |

The path `unverified → in_review → verified` is the process; **the database does not enforce the
order**. Nothing stops a row going from `unverified` straight to `verified`, and nothing requires a
row to sit in `in_review` first. What the database does enforce is the two things that matter more:
a verified row must name who verified it and when, and on the seven catalogue tables it must have
gone through the one function allowed to say so.

## An edit to a verified row sends it back (0043)

The guard in `0012` refuses a row that _becomes_ verified without an approval, and it lets an
ordinary edit through: an `UPDATE` that leaves `verified_by` and `verified_at` alone is not a new
approval. Until `0043` that also meant an edit could change the fact the reviewer signed for while
the row kept saying «موثّق» with the reviewer's name on it — a rename, a different maker, a
different source page, and the audit trail said nothing because `verification_status` never moved.

`0043` closes that half. `vdv_demote_edited_verified()` is an `AFTER UPDATE` trigger on the eleven
guarded tables. When a row is `verified` before and after the statement and any column other than
the four bookkeeping ones changed — `updated_at`, `verification_status`, `verified_by`,
`verified_at` — the row goes back to `unverified`, `verified_by` and `verified_at` are cleared, and
the demotion is a normal status transition: the existing audit trigger writes
`verified → unverified` with the actor and a reason that names the columns that changed
(`auto-demoted: a verified row changed (name); it needs a review again`).

Every column rather than a per-table list is deliberate: a list stops covering a column the day
someone adds one, and the hole comes back without a failing test. The cost is that a harmless edit
also sends the row back for review, which is the direction to be wrong in.

Two consequences worth knowing:

- `RETURNING` in the statement that made the edit shows the row before the demotion, because the
  trigger runs after the statement. Read the row again if the caller needs the new state.
- Re-approving is the same call it always was: the row is no longer `verified`, so
  `fn_approve_verified` accepts it and writes a second audit row.

## The seven tables, and what each one carries

`verification_status` appears on seven tables. Six have a uuid primary key called `id`;
`vehicle_slot_options` got a surrogate `id` in `0010` precisely so the audit trail could point at it.

| Table                    | `source_id`          | `verified_by` / `verified_at` | `verified` check                                                                 | Approval guard |
| ------------------------ | -------------------- | ----------------------------- | -------------------------------------------------------------------------------- | -------------- |
| `asset_licenses`         | — (has `source_url`) | yes, from `0001`              | `ck_license_verified_fields` (VALID, and also demands `evidence_media_asset_id`) | yes            |
| `compatibility_records`  | yes                  | yes, from `0001`              | `ck_compat_verified_fields` (VALID)                                              | yes            |
| `vehicle_slot_options`   | yes, added by `0010` | added by `0010`               | `ck_vehicle_slot_options_verified_fields` (VALID)                                | yes            |
| `engine_configurations`  | yes                  | added by `0010`               | `ck_engine_configurations_verified_fields` (NOT VALID)                           | yes            |
| `vehicle_configurations` | yes                  | added by `0010`               | `ck_vehicle_configurations_verified_fields` (NOT VALID)                          | yes            |
| `dimensions`             | yes                  | added by `0010`               | `ck_dimensions_verified_fields` (NOT VALID)                                      | yes            |
| `vehicle_specifications` | yes                  | added by `0010`               | `ck_vehicle_specifications_verified_fields` (NOT VALID)                          | yes            |

That is **7 audit triggers, 7 approval triggers and 2 append-only triggers** on `verification_audit`,
16 of the schema's 28 non-internal triggers.

Four of the checks are `NOT VALID`, and the reason is recorded in `0010` itself: 18 rows were
already `verified` with no `verified_by` and no `verified_at` (5 in `engine_configurations`, 5 in
`vehicle_configurations`, 4 in `dimensions`, 4 in `vehicle_specifications`). A `VALID` check cannot
be created over rows that break it, and `0010` deliberately does not rewrite those rows. `NOT VALID`
still refuses every new insert and every update of a row it touches, so no new unattributed claim
can be written; demoting the 18 is a separate change, not a schema migration. Until then, updating
one of those 18 rows is refused.

## Who is allowed to write `verified`

### The guard: `vdv_require_approval` (`0012`)

A `BEFORE INSERT OR UPDATE` row trigger on all seven tables. It lets the write through when:

1. `NEW.verification_status <> 'verified'` — every other state is untouched by this guard; or
2. it is an `UPDATE` of a row that was already `verified`, with `id`, `verified_by` and
   `verified_at` all unchanged. Ordinary edits to an already-verified row are not re-approvals, and
   this clause is also what keeps `0012` from having to touch the 18 legacy rows; or
3. it finds and consumes a matching row in `vdv_internal.approval_context` for the current backend:
   same `pg_backend_pid()`, same table, same record, same `actor_id` as `NEW.verified_by`, and a
   `confidence` equal to the current `app.confidence` setting.

Otherwise it raises `insufficient_privilege` (`42501`) with the message
`Use fn_approve_verified to mark a row verified or change its verification attribution`. The
function is `SECURITY DEFINER` with `search_path` pinned to `pg_catalog, pg_temp`, and `PUBLIC` has
no `EXECUTE` on it.

### The one writer: `fn_approve_verified`

```sql
SELECT public.fn_approve_verified(
  'vehicle_configurations',           -- p_table, one of the seven, checked against an allowlist
  '0b0c…',                            -- p_record_id
  92,                                 -- p_confidence, integer 90..100 inclusive
  '5f2e…',                            -- p_actor, a users.id, required
  'checked against the second source' -- p_reason, optional
);
```

What it does, in order:

1. Refuses `NULL` or out-of-range confidence with `check_violation` (`23514`). **90 is the floor**;
   an 89 is a rejected call, not a low-confidence verification.
2. Refuses a table outside the seven with `invalid_parameter_value` (`22023`).
3. Refuses a `NULL` actor: an unattributed verification is not a verification.
4. Inserts one row into `vdv_internal.approval_context` for this backend.
5. Sets `app.actor`, `app.reason` and `app.confidence` for the transaction, so the audit trigger
   records who and why without every call site having to pass them.
6. Runs the `UPDATE` that sets `verification_status = 'verified'`, `verified_by` and
   `verified_at = now()`, on a row whose status is not already `verified`.
7. Requires exactly one row affected, else `no_data_found` (`02000`) — a wrong id and an
   already-verified row both fail loudly instead of silently doing nothing.
8. Raises if the approval-context row survived, then clears the three settings.

Because the context row is keyed by `pg_backend_pid()` and deleted by the trigger in the same
statement, a client that sets `app.actor` and `app.confidence` by hand gets nowhere: it can satisfy
the GUC check but never the context row. That is the whole point of `0012`, and its own header says
so: _a custom GUC alone is not authority: any SQL client can set `app.actor` and `app.confidence`._

## The audit trail

`verification_audit` is the record. One row per status change, and the level of a record is its
newest row; no row means nobody has said anything about it.

| Column             | Type                  | Notes                                                                                                  |
| ------------------ | --------------------- | ------------------------------------------------------------------------------------------------------ |
| `id`               | `bigint`              | `BIGSERIAL` primary key                                                                                |
| `table_name`       | `varchar(63)`         | the physical table; no foreign key, because the trail covers seven                                     |
| `record_id`        | `uuid`                | primary key of the record in `table_name`; the pair is the join key                                    |
| `old_status`       | `verification_status` | `NULL` only on the first row for a record                                                              |
| `new_status`       | `verification_status` | the level from this row onward                                                                         |
| `confidence_level` | `integer`             | `NULL` or 0–100 (`ck_verification_audit_confidence`)                                                   |
| `reviewer`         | `varchar(120)`        | a person's name or a reserved machine actor such as `system:seed`; `NULL` means the writer did not say |
| `reason`           | `text`                | why it changed, with the sources when the level is `verified`                                          |
| `at`               | `timestamptz`         | `now()`                                                                                                |

`ix_verification_audit_record` on `(table_name, record_id, at DESC)` is the read path.

The writer is `verification_status_audit()`, an `AFTER INSERT OR UPDATE OF verification_status`
trigger on all seven tables. It logs:

- on `INSERT`, only when the row is written as something other than `unverified` — `unverified` is
  the default and means nobody has said anything yet, so logging it would fill the trail with noise;
- on `UPDATE`, only when the level actually changed.

It reads the record id as `(to_jsonb(NEW) ->> 'id')::uuid`, which is the same expression on all
seven tables and lets it name the table when a row has no `id` instead of failing on `NEW.id`. It
reads `app.actor`, `app.reason` and `app.confidence`; unset settings are stored as `NULL` and the
change is still recorded, just unattributed. A confidence that is set but is not a number is treated
as absent rather than failing the caller's write.

### Append-only, enforced

Two triggers, one function:

- `trg_verification_audit_no_update_or_delete` — `BEFORE UPDATE OR DELETE`, row level;
- `trg_verification_audit_no_truncate` — `BEFORE TRUNCATE`, statement level, because `TRUNCATE`
  fires no row triggers at all.

Both call `verification_audit_append_only()`, which raises `insufficient_privilege`. A correction is
a new row, never an edit.

The limits are written into the table comment and they are real: the table owner can still
`ALTER TABLE … DISABLE TRIGGER`, nothing here prevents `DROP TABLE`, and the actual lock would be a
role holding `INSERT` and `SELECT` only. Today the API, the migrations and the tests all connect as
one role, so that lock does not exist yet. It is M2 work.

## `set_config('app.actor')` — where it is called, and what it is not

| Call site                      | What it sets                                                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------- |
| `fn_approve_verified` (`0012`) | `app.actor`, `app.reason`, `app.confidence`, transaction-local (`true`), then clears them                             |
| `apps/api/src/vdv/vdv.spec.ts` | the same three, in tests, to exercise the audit path                                                                  |
| Seed and `0010` itself         | reserved actor strings `system:seed` and `system:migration-0010`, written straight into `verification_audit.reviewer` |

`app.actor` is an annotation channel, not an identity. Any client can set it, which is exactly why
`0012` stopped trusting it and put a private table behind it. Even with the guard, the strongest
thing the database can prove is _"`fn_approve_verified` ran for this row with this actor"_ — it
cannot prove that a human read the sources. That claim lives in `reason`, in the API's JWT-protected
caller, and in the review report; the database records it, it does not verify it.

## What else stands between a row and `verified`

Promotion is not only the guard. These fire on the same writes:

- `license_guard` on `media_assets`, `assets_3d`, `vehicle_3d_models`, `vehicle_images` and
  `product_images`: a row with `status = 'published'` is refused unless `license_is_approved()` —
  which means the licence is `verified`, `commercial_use_allowed`, has `verified_by`, `verified_at`
  and `evidence_media_asset_id`.
- `license_revocation_guard` on `asset_licenses`: an approved licence cannot lose approval while
  published content still points at it. Unpublish the content first.
- `vcfg_level_guard` on `vehicle_configurations`: `content_level >= 2` needs at least one published
  `vehicle_images` row with an approved licence; `content_level >= 3` also needs a published
  `vehicle_3d_models` row with an approved licence.
- `assert_3d_asset_publishable` and `assert_3d_model_publishable`: a published 3D asset needs
  `license_id`, compression and a parent model; a published model needs `license_id` and
  `poly_count`.
- `assert_slot_option_fitment` and `assert_compat_record_stays_offered`: a product-backed option,
  and any wheel option, needs a verified compatibility record.
- The foreign keys: `verified_by` is a `users.id`. A name is not accepted anywhere in the schema.

So the practical order for a catalogue row is: source first (`data_sources` with a URL), licence
next (an approved `asset_licenses` row where the row is content), then the review, then
`fn_approve_verified`.

## Reads

There is no HTTP write route. `WP3` deliberately ships reads only:

| Route                               | Returns                                             |
| ----------------------------------- | --------------------------------------------------- |
| `GET /vdv/configurations/:id`       | the configuration's status and its newest audit row |
| `GET /vdv/configurations/:id/audit` | up to 50 audit rows, newest first                   |

Both sit behind `JwtAuthGuard`, both send `Cache-Control: private, no-store`, a bad uuid is a `400`
and a missing configuration is a `404`. The write path is `VdvService.approveVerified()`, which
validates the confidence in TypeScript before calling the function, and is for authorized internal
reviewers.

The proposal side is `scripts/vdv/verify-engine.ts`. It scores a configuration from its
`vehicle_specifications`: a spec counts as matched only when two **distinct** source ids agree on
the same value, confidence is `floor(matched × 100 / total)` so 89.x can never round up to 90, and
any definition with two different values is a conflict. `canAutoVerify` needs confidence ≥ 90 and no
conflicts. The engine proposes; it cannot promote. Its report is
[`data-verification-report.md`](../reports/data-verification-report.md), written from a `READ ONLY`
snapshot.

## What this does not do yet

1. **The database owner can bypass every guard.** `DISABLE TRIGGER`, or `ALTER TABLE … OWNER TO`,
   defeats `vdv_require_approval`. The migration says so itself. The fix is a separate migration
   owner and a restricted runtime role — M2.
2. **No transition order is enforced.** `unverified → verified` in one statement is allowed if the
   attribution columns are set and the call goes through `fn_approve_verified`. If the process
   requires `in_review` first, that rule lives in the application, not the database.
3. **`reviewer` is free text.** `verification_audit.reviewer` is `varchar(120)`, not a foreign key to
   `users`. Only `verified_by` on the row itself is a real user reference.
4. **Confidence is not stored on the record**, only in the audit row. Reading "how sure are we" for
   a row means reading its newest audit row.
5. **18 legacy verified rows** still carry no attribution, and four checks are `NOT VALID` because
   of them.
6. **The two-source rule cannot be satisfied on the schema as it stands.** The scoring engine
   counts a spec as matched when two distinct `source_id`s agree on it, and it reads one row per
   spec: `SELECT definition_id, value_number::text, value_text, source_id FROM
vehicle_specifications WHERE vehicle_configuration_id = $1`. But `uq_vehicle_spec` is
   `UNIQUE (vehicle_configuration_id, definition_id)`, so a configuration can hold **one row per
   spec, with one `source_id`**, and a second independent source for the same spec has nowhere to
   go. `matchedSpecs` therefore stays 0 for real rows, and `canAutoVerify` can never be true. This
   is why the ten real variants sampled in the WP3 report score 0 and come out `unverified`. The
   scoring code is correct in isolation (its own tests cover the two-source rule); the physical
   schema cannot feed it. Storing per-spec provenance for more than one source needs a separately
   approved design before any automated approval is enabled — it is not a bug to patch inside this
   package.

## Evidence

- [`m1-wp3-vdv-report.md`](../reports/m1-wp3-vdv-report.md) — the package that built this, with the
  routine, the guard and the rollback.
- `docs/reports/evidence/wp3/approval-guard-postgres16.txt` — 89, `NULL`, 90 and direct writes on
  PostgreSQL 16.16, with the error codes.
- `docs/reports/evidence/wp3/db-constraints-postgres16.txt` — 87/87 constraint tests.
- `docs/reports/evidence/wp3/db-rollback-postgres16.txt` — `0012` down/up on a seeded database.
