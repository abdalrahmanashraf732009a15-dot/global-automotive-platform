# VDV - the data verification system

خلاصة بالعربي: النظام ده بيسجّل لكل سجل في الكتالوج مستواه في التحقق - **verified** (مصدرين مستقلين متفقين)، **possible** (مصدر واحد، ومايتعرضش أبداً على إنه مؤكد)، **unknown** (لسه محدش راجعه أو المراجعة فشلت). المستوى مايتخزنش جوه السجل نفسه، بيتقري من آخر صف في جدول `verification_audit`، فمفيش مستوى بيتغيّر من غير صف بيقول مين غيّره وامتى وليه. الجدول **append-only**: مفيش تعديل ولا حذف، والتصحيح صف جديد. السكربت `scripts/verify-data.ts` بيعدّ المستويات لكل جدول، بيعلم السجلات اللي ثقتها أقل من 50، وبيبني `docs/reports/data-verification-report.md`. الجداول اللي لسه مش موجودة (`models`, `variants` - بتاعة WP4) بتتكتب "table not found" والسكربت بيكمّل عادي. السكربت قراية بس: مفيش أي سجل بيتعدل.

## Why this exists

The owner's rule for this catalogue is that a value is only **verified** when two independent sources agree, and that a single-source value stays unverified with its source and the date it was checked. Two other rules sit next to it: a missing value is not the same as a value that was never checked, and nothing is ever invented to fill a gap.

The schema already had a `verification_status` enum (`unverified`, `in_review`, `verified`, `rejected`, `deprecated`) on seven tables. It answers "may this row be published" for those tables, and it cannot answer three things this system needs:

- **Who changed the level, when, and why.** The enum is a column: a value changes and the previous one is gone. There is no trail, so a level cannot be audited after the fact.
- **A level for tables that do not carry the enum.** `brands`, `vehicle_models`, `generations`, `trims` and the rest have no such column, and adding one to every table would put a second copy of the same fact in the schema.
- **Confidence that is separate from the level.** "One source says so, and I am 90% sure" and "two sources agree, and I am 40% sure" are different states, and only a separate number can hold that.

So the level moved out of the records and into a trail, and the trail is the only place a level is read from.

## The three levels

| Level      | Meaning                                                                      | What may be shown                                      |
| ---------- | ---------------------------------------------------------------------------- | ------------------------------------------------------ |
| `verified` | Two independent sources agree on the value.                                  | The value, as confirmed.                               |
| `possible` | One source says so, or the sources disagree and one is stronger.             | The value, never as confirmed, always with its source. |
| `unknown`  | Nothing has checked it yet, or the check failed, or the source was rejected. | The value is not presented as checked at all.          |

`unknown` is deliberately one level and not two. "Nobody has looked" and "somebody looked and could not confirm" are different facts about the work, and they are told apart by the `reason` on the audit row, not by a fourth enum value. Splitting them would mean a report where the level alone no longer says whether anything is known, which is the property the reader needs most.

The levels do not replace `verification_status`. The two vocabularies are kept apart on purpose: the enum is a publication gate on seven tables, the trail is the verification record for every catalogue table. The report shows both side by side and never converts one into the other, because a conversion would invent a rule the owner never gave.

## The trail: `verification_audit`

`packages/db/migrations/2026121202_vdv_audit.sql` creates the type and the table.

| Column             | Type           | Why                                                                                                                 |
| ------------------ | -------------- | ------------------------------------------------------------------------------------------------------------------- |
| `id`               | `BIGSERIAL`    | Insert order, and the tie-break when two rows share a timestamp.                                                    |
| `table_name`       | `varchar(63)`  | The physical table the record lives in. No foreign key: the trail covers many tables.                               |
| `record_id`        | `uuid`         | The record's primary key. The pair `(table_name, record_id)` is the join key.                                       |
| `old_status`       | `vdv_status`   | The level this row replaces. `NULL` only on the first row for a record, so a gap in the chain is visible.           |
| `new_status`       | `vdv_status`   | The level from this row onward. Newest row wins.                                                                    |
| `confidence_level` | `integer`      | 0-100, `NULL` when the reviewer recorded no number (which is not 0). Checked by `ck_verification_audit_confidence`. |
| `reviewer`         | `varchar(120)` | A person's name or the agent that ran the check. Text, so a level is never unattributed.                            |
| `reason`           | `text`         | Why the level changed, with the sources when the level is `verified`.                                               |
| `at`               | `timestamptz`  | When. Defaults to `now()`.                                                                                          |

Index: `ix_verification_audit_record` on `(table_name, record_id, at DESC)`, which is the exact shape the reader uses: one table, one record, newest first.

**Append-only.** No `UPDATE`, no `DELETE`, no trigger that rewrites history. A correction is a new row whose `old_status` is the level it replaces. That is the whole reason the table exists: a level that can be quietly edited is a level nobody can rely on.

**`old_status` is nullable and `new_status` is not.** The first row for a record has nothing before it. Every later row names what it replaced, so if a row goes missing the chain shows it, and a level cannot be changed by deleting a row.

**No foreign key on `record_id`.** PostgreSQL has no polymorphic foreign key. The alternative - one audit table per table - would make the "how much of the catalogue is verified" question a union over seventeen tables and a new one for every table added. The cost of the choice is that a deleted record leaves its trail behind, which is the behaviour we want for an audit trail anyway.

**Nothing writes to it yet.** The write path (an admin action that records a level change, with its reviewer and reason) is not part of this order and does not exist. Until it does, every level in the report is `unknown` on a fresh database, and that is the honest reading of a schema with an empty trail: nothing has been verified yet.

## The report: `scripts/verify-data.ts`

```
DATABASE_URL=postgresql://... node scripts/verify-data.ts
node scripts/verify-data.ts --json --top 20
```

What it does, in order:

1. Reads `DATABASE_URL` (or `--database-url`), falling back to the same local default `packages/db/src/env.ts` uses.
2. Checks which tables in scope exist, by `pg_class`, not by trying a query and catching the error.
3. For each table that exists and has a single `uuid` primary key: counts its rows and, for each one, takes the newest audit row and adds it to `verified`, `possible` or `unknown`. A record with no audit row counts as `unknown`.
4. Counts the records whose newest audit row has `confidence_level < 50`, and lists them with the reviewer and the time.
5. For tables that still carry `verification_status`, reads that distribution and shows it in its own column.
6. Writes `docs/reports/data-verification-report.md` (or prints JSON with `--json`).

The tables it covers are the catalogue records: `brands`, `vehicle_models`, `generations`, `production_years`, `trims`, `vehicle_configurations`, `engine_configurations`, `vehicle_specifications`, `dimensions`, `vehicle_images`, `engines`, `transmissions`, `drivetrains`, `markets`, `media_assets`, `data_sources`, `compatibility_records`. `models` and `variants` are named by the order and created by WP4; while they are absent the report says `table not found` and the run continues. A table that exists but whose primary key is not a single `uuid` is reported with that reason instead of being counted wrongly.

**Read-only, and it says so.** Every statement is a `SELECT`. It never inserts, updates, deletes or creates anything, and no record is touched. The report file is the only thing it writes.

**Why `pg` and not `psql`.** The order's sketch ran `psql` through `pnpm exec`. That needs a client binary in the image and a shell round-trip per query; the repository already talks to PostgreSQL through `pg` (the seed, the importer, the constraint suite, the scratch-database helper), so the script uses the same driver and the same `DATABASE_URL`. One less thing that has to exist in CI. `pg` is a root `devDependency` for this script only.

**What the run does not prove.** A run against a local database proves the SQL and the report; it does not prove that any record is verified, because no record has an audit row yet. The numbers are a baseline, not an achievement.

## Migration numbering

The order named the file `2026121202_0011_vdv_audit.sql`. The repository has two formats in flight: `0006`-style numbers on this base, and a date prefix adopted for the three sprint-base migrations in #162 (`2026121101`, `2026121102`, `2026121103`), because a date prefix sorts after every numeric migration and so removes the number collisions the conflict report (#155) listed. This file follows the date prefix and drops the redundant `0011`, giving `2026121202_vdv_audit.sql`: it sorts after the renumbered `2026121103` and after the current `0008`, so it applies last either way. The `02` sequence keeps it clear of any `2026121201_*` migration written on the same day.

## Known limits

- **No write path.** Nothing records a level yet; the report shows `unknown` until an admin action writes to the trail.
- **`uuid` primary keys only.** Every catalogue table has one today. A future table with a composite or non-uuid key needs a decision (a text `record_id`, or a per-table trail) before it can be covered.
- **A deleted record keeps its trail.** Counted as neither a row nor a level; the trail row stays, which is the intended behaviour for an audit.
- **The legacy enum is not migrated.** The seven tables keep their `verification_status` column, unchanged. Converting the existing values into audit rows is a separate, reviewable step: it would write rows to the trail for records that already exist, and that is exactly the kind of change that needs its own order.
