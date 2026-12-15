# Backups (WP26)

Three scripts and a manifest. A backup is a `pg_dump` file plus a JSON manifest next to it that
records what the dump holds; the verify script re-reads the dump and checks it against that
manifest; the restore script replays it and checks the result. No paid service is involved
anywhere: the dump is a file on the host, the manifest is JSON, and the tools are the PostgreSQL
client binaries the project already needs.

| File              | What it does                                                                      |
| ----------------- | --------------------------------------------------------------------------------- |
| `backup.ts`       | `pg_dump` + manifest + the 30-day retention pass                                  |
| `verify.ts`       | checks a dump against its manifest; optionally compares it with the live database |
| `restore.ts`      | restores a dump (`pg_restore`), checks the result, drops the scratch copy again   |
| `lib.ts`, `pg.ts` | the pure parts and the client-tool wrappers                                       |
| `tests/`          | the unit tests, no database needed                                                |

Policy and the recovery plan live in [`docs/ops/backup-policy.md`](../../docs/ops/backup-policy.md)
and [`docs/ops/disaster-recovery.md`](../../docs/ops/disaster-recovery.md).

## Requirements

- Node 22 and the repository's `pnpm install` (the scripts run through `tsx`).
- PostgreSQL client tools of the **same major version as the server**. `pg_dump` refuses a newer
  server, so a 14 client cannot back up a 16 server. Debian/Ubuntu:
  `sudo apt-get install postgresql-client-16`. Point the scripts at a specific install with
  `PG_DUMP`, `PG_RESTORE` and `PSQL` (the CI job does this).
- A database URL in `DATABASE_URL`, or passed as `--database-url`.

## Take a backup

```bash
pnpm backup                                   # into ./backups, 30 days, label "daily"
pnpm backup --out /var/backups/vision --label nightly
BACKUP_DIR=/var/backups/vision pnpm backup
```

It prints what it wrote:

```
backup: gap_dev at postgresql://gap@127.0.0.1:55432/gap_dev
backup: out /tmp/bk, retention 30 days, keep newest 7
backup: wrote /tmp/bk/gap-daily-20261215T193433Z.dump (294.7 KiB, 124 ms)
backup: sha256 d6df308bc409e8a3416de9abca36065893f8f3ffe089fcca455d50a99f8ea75b
backup: 71 tables, 162 rows, migration head 0019_image_cleanup
backup: manifest /tmp/bk/gap-daily-20261215T193433Z.dump.manifest.json
retention: 1 backup(s) kept, nothing older than 30 days
```

The dump is written mode `0600` and so is the manifest. A dump holds everything in the database,
including password hashes and session rows, so treat the backup directory as production data.

### Daily schedule

The script does one backup and exits; a timer runs it. On a host with cron:

```cron
# 02:00 UTC every day; output appended to the backup log
0 2 * * * cd /srv/global-automotive-platform && set -a && . ./.env && set +a && \
  BACKUP_DIR=/var/backups/vision pnpm backup >> /var/log/vision-backup.log 2>&1
```

A systemd timer or the host's scheduler works the same way. Nothing in CI takes the daily backup:
CI has no access to the production database, and a backup that runs in CI would be a backup of a
throwaway database.

## Verify a backup

```bash
pnpm verify:backup --manifest /var/backups/vision/gap-daily-20261215T020000Z.dump.manifest.json
pnpm verify:backup --manifest ... --database-url "$DATABASE_URL" --require-no-drift
```

Six checks, and the exit code is 1 if any fails:

1. the manifest is one this version can read,
2. the dump's size and sha256 are the ones recorded when it was written,
3. the dump's table of contents lists exactly the tables the manifest lists,
4. every table's COPY block has the row count the manifest recorded,
5. every table's COPY block has the sha256 the manifest recorded,
6. (with `--database-url`) how far the live database has moved on since the backup.

The last one is drift, not corruption, so it is reported and does not fail the check unless
`--require-no-drift` is passed.

## Restore

A rehearsal that cannot hurt anything: restore into a throwaway database, check it, drop it.

```bash
pnpm restore:backup --latest /var/backups/vision --scratch
```

```
restore: gap-daily-20261215T193433Z.dump (294.7 KiB, 71 tables, 162 rows)
restore: created gap_restore_26e15df9 on postgresql://gap@127.0.0.1:55432/gap_dev
restore: pg_restore finished in 184 ms
restore check: gap_restore_26e15df9
  PASS  tables: 71 tables, as the manifest says
  PASS  rows and content: 162 rows, every table's content md5 matches
  PASS  migration head: 0019_image_cleanup (manifest 0019_image_cleanup)
  all 3 checks passed
restore: dropped gap_restore_26e15df9
```

A real restore into a named database. It refuses a database that already holds tables unless
`--force` says so, because a restore replaces what is there:

```bash
pnpm restore:backup --manifest /var/backups/vision/gap-daily-20261215T020000Z.dump.manifest.json \
  --into "postgresql://user:pass@host:5432/gap_dev" --force
```

`--keep` keeps the throwaway database (and prints its URL) instead of dropping it. A restore that
does not match the manifest is a failed restore: the script exits 1 and leaves the database in
place to be looked at.

## Retention

30 days by default, and the newest 7 backups are never deleted, so a run of failed backups cannot
leave the project with nothing. Retention is a property of the directory: run it with the same
`--out` every day.

```bash
pnpm backup --prune-only --out /var/backups/vision     # delete expired backups, take none
pnpm backup --no-prune --out /var/backups/vision       # take one, delete nothing
pnpm backup --dry-run --out /var/backups/vision        # print the plan, write nothing
```

## Options

| Option             | Default                     | Meaning                                                 |
| ------------------ | --------------------------- | ------------------------------------------------------- |
| `--database-url`   | `DATABASE_URL`              | the database to dump                                    |
| `--out`            | `BACKUP_DIR`, `backups`     | where dumps and manifests go                            |
| `--retention-days` | `BACKUP_RETENTION_DAYS`, 30 | how long a backup is kept                               |
| `--keep-last`      | 7                           | never delete the newest N                               |
| `--label`          | `daily`                     | appears in the file name                                |
| `--no-prune`       | off                         | take the backup, delete nothing                         |
| `--prune-only`     | off                         | retention pass only                                     |
| `--dry-run`        | off                         | print what would happen, write and delete nothing       |
| `--strict`         | off                         | fail when the source changed while the dump was running |

Exit codes for all three scripts: `0` ok, `1` a check or the dump failed, `2` a usage mistake.

## The manifest

```json
{
  "manifest_version": 1,
  "label": "daily",
  "database": "gap_dev",
  "created_at": "2026-12-15T19:34:33.509Z",
  "finished_at": "2026-12-15T19:34:33.626Z",
  "duration_ms": 124,
  "server_version": "16.16 (Ubuntu 16.16-1.pgdg22.04+1)",
  "pg_dump_version": "pg_dump (PostgreSQL) 16.16",
  "format": "custom",
  "file": "gap-daily-20261215T193433Z.dump",
  "bytes": 301812,
  "sha256": "d6df308b…",
  "migration_head": "0019_image_cleanup",
  "table_count": 71,
  "row_count": 162,
  "source_drift": [],
  "retention_days": 30,
  "tables": {
    "public.vehicles": {
      "rows": 5,
      "copy_sha256": "…",
      "content_sha256": "…"
    }
  }
}
```

`copy_sha256` is the sha256 of the table's COPY block inside the dump: the bytes a restore
replays, readable without a server. `content_sha256` is an md5 of the same rows computed in SQL on
the source, so a restored database can be compared with the backup it came from. Tables are keyed
by schema and name, because the database has more than one schema.

The URL is never written: it carries the password. Only the database name is recorded.

## What this does not do

- **No off-host copy.** The scripts write to `BACKUP_DIR`. Keeping that directory on storage that
  survives the database host is an operator step, and the policy says so.
- **No WAL archiving / point-in-time recovery.** The restore point is the last dump: up to 24
  hours of data can be lost, which is the RPO in the policy.
- **No Neon-specific snapshot.** A Neon snapshot would be a second copy inside a service the
  project does not pay for and whose retention window the project does not control. `pg_dump`
  works against Neon and against any other PostgreSQL 16 server, so it is the one path that is
  always available.
- **No scheduling.** A timer runs the script; the script does not schedule itself.

## Where it runs in CI

The Database job runs `packages/db/src/test-backup-restore.ts` on every push, against a
`postgres:16` service with `postgresql-client-16` installed. That test builds a seeded database,
dumps it, restores it, compares schema and content, and then runs these three scripts end to end
(backup, verify, a scratch restore, a corrupted manifest, and the retention pass), so the scripts
cannot rot without a red job.

The unit tests in `tests/` run with `pnpm test:backup`, which `pnpm test` includes. They need no
database and no client tools.
