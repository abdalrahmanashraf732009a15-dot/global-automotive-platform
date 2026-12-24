# Disaster recovery

WP26, order 042/044. The policy is [`backup-policy.md`](backup-policy.md); this is the plan for the
day it is needed. Every command below is copy-pasteable, and every step says what a good result
looks like, so a recovery can be checked instead of hoped for.

## Objectives

| Scenario                                | RPO                        | RTO     |
| --------------------------------------- | -------------------------- | ------- |
| Database host lost, or database deleted | 24 h                       | 60 min  |
| Bad migration or corrupted data         | 24 h                       | 90 min  |
| One table's rows deleted by mistake     | 24 h                       | 60 min  |
| Backup found corrupt during a drill     | 48 h (previous day's dump) | 60 min  |
| Credentials or sessions compromised     | 24 h                       | 120 min |

RPO is how much data can be lost: the last dump is at most 24 hours old, so anything written since
it is gone. RTO is how long the recovery takes: a measured restore of the current dataset is under
a second, so the 60 minutes is setup, checking and telling people, not the copy itself. Both
numbers assume a dump exists and is on storage that survived whatever failed.

## Before anything

1. **What is actually broken?** Follow [`incident-checklist.md`](incident-checklist.md) first. A
   web page that will not load is usually not a lost database.
2. **Where is the newest good backup?**
   `ls -lt "$BACKUP_DIR" | head` then
   `pnpm verify:backup --latest "$BACKUP_DIR"` — every check must pass before a restore is
   planned on top of that file.
3. **Write down the time.** The RPO clock starts at the last good backup's `finished_at`, not at
   the moment someone noticed.

## Runbook 1: the database is gone

The host died, the database was deleted, or the provider lost it.

1. **Provision a PostgreSQL 16 database.** A local server, `docker compose up -d` from the
   repository, or a free hosted instance. Nothing here needs a paid plan.
2. **Point `DATABASE_URL` at it** and check the client tools match the server:
   `psql "$DATABASE_URL" -tAc 'show server_version;'` and `pg_dump --version` must show the same
   major version.
3. **Restore the newest verified dump into the empty database:**

   ```bash
   pnpm restore:backup --latest "$BACKUP_DIR" --into "$DATABASE_URL"
   ```

   Expected: `pg_restore` exits 0, then three `PASS` lines (tables, rows and content, migration
   head) and `restore: done, … matches the backup`.

4. **If the restore refuses because the database already holds tables**, that is the guard
   working: either the target is the wrong database, or it is the right one and `--force` is the
   deliberate answer.
5. **Re-apply nothing.** The dump carries the schema and the `pgmigrations` rows, so the database
   is already at the migration head the manifest names. Running `pnpm db:migrate:deploy` after a
   restore of the current head is a no-op; running it against an older dump applies only what came
   after it, which is the intended way to move a restored database forward.
6. **Check the application**: `curl -s localhost:4000/health`, then load `/ar` and `/en`, then
   `pnpm --filter @gap/db test:image-registry` if the database was rebuilt by hand.
7. **Tell the owner what users lost**, in data terms: which day and hour the restored data ends
   at, and what was written after it.

## Runbook 2: a migration broke the database

1. **Stop the application** so nothing writes into a half-migrated schema.
2. **Try the migration's own rollback first** (`docs/ops/database-migration-and-rollback.md`). It
   is faster than a restore and loses nothing.
3. **If the rollback is not enough**, restore the newest dump into a throwaway database and look
   at it before touching the real one:

   ```bash
   pnpm restore:backup --latest "$BACKUP_DIR" --scratch --keep
   ```

   `--keep` prints the URL of the restored copy. Compare the tables the migration touched; that is
   where the evidence is.

4. **Decide, and write the decision down**: roll forward with a fix, or restore the dump into the
   real database (`--into … --force`) and accept the data written since it.
5. A restore into the real database throws away everything written after the dump. Say that out
   loud before doing it.

## Runbook 3: rows deleted by mistake

1. Restore the newest dump into a throwaway database with `--scratch --keep`.
2. Copy the missing rows out of it:

   ```bash
   pg_dump --data-only --table=public.vehicle_configurations \
     --where="id IN (…)" "$RESTORED_URL" > /tmp/rows.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f /tmp/rows.sql
   ```

3. Check the row count against the manifest's entry for that table.
4. Drop the throwaway database when done.

## Runbook 4: a backup turns out to be corrupt

1. `pnpm verify:backup --latest "$BACKUP_DIR"` fails on the sha256, the table of contents or a
   COPY block.
2. **Do not restore from it.** Try the previous one:
   `pnpm verify:backup --manifest "$BACKUP_DIR/<previous>.dump.manifest.json"`.
3. If that one passes, the RPO grows to two days and the project is still recoverable. Tell the
   owner which window is exposed.
4. If no backup passes, the honest answer is that there is no backup. Say so immediately; the
   longer it is discovered late, the worse the position.
5. Afterwards: why did the bad dump get written? The backup refuses a dump that is missing a
   table, and records a sha256, so a corrupt dump that passed means the corruption happened after
   it was written — look at the storage.

## Runbook 5: credentials or sessions compromised

1. Rotate what is exposed: the database password, `JWT_ACCESS_SECRET`, any provider key in `.env`.
   Rotating `JWT_ACCESS_SECRET` invalidates every issued token.
2. Force every session out:

   ```bash
   psql "$DATABASE_URL" -c "DELETE FROM auth_sessions;"
   ```

3. Check `audit_logs` for the window and `users` for changed addresses or roles.
4. If rows were changed, restore into a throwaway database, diff the affected tables against it,
   and repair from the diff rather than restoring over live data.
5. A dump taken before the compromise is the clean reference. A dump taken after it is not: mark
   backups in the affected window and tell the owner before restoring one.

## After any restore

- [ ] `pg_restore` exited 0 and the restore check printed three `PASS` lines.
- [ ] `curl -s localhost:4000/health` answers.
- [ ] `/ar` and `/en` load, and signing in works (that exercises `users`, `auth_sessions`, roles).
- [ ] The newest migration in `pgmigrations` is the one the manifest recorded.
- [ ] Row counts on the tables the incident touched match the manifest.
- [ ] The timeline is written: when it broke, what was restored, what data ends where, who was told.
- [ ] If the restore took longer than the RTO, why.

## Drills

A backup nobody has restored is a hope. The drill is the evidence.

| Date       | What                                                                                                                                                        | Result                                                                                                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 2026-12-15 | First drill: dump 71 tables / 162 rows (dev seed), verify (6 checks), scratch restore into a throwaway database on PostgreSQL 16.16 with `pg_restore` 16.16 | PASS: dump 294.7 KiB in 124 ms, restore 184 ms, every table's row count and content md5 matched, migration head `0019_image_cleanup`; the throwaway database was dropped |

Drill record template: date, which dump (`file`, `finished_at`), server and client version, restore
duration, check results, anything that needed a second attempt.

## Known gaps

- No timer is installed yet, and no off-host copy is automated. Until both exist, a host failure
  takes the database and its backups together, and this plan has nothing to restore from. This is
  the first item to close, and it needs the owner's decision on where the second copy lives.
- No point-in-time recovery: the RPO is 24 hours, not minutes.
- No automated alert when a backup is missed. The freshness check exists
  (`pnpm verify:backup --latest "$BACKUP_DIR" --max-age-hours 26`); something has to run it and
  read the exit code.
- The numbers above come from the development seed. The first production drill replaces them.
