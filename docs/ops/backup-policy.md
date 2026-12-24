# Backup policy

WP26, order 042/044. This is the rule; [`disaster-recovery.md`](disaster-recovery.md) is what to do
when it is needed, and [`scripts/backup/README.md`](../../scripts/backup/README.md) is how the
scripts work.

## What is backed up

The whole database behind `DATABASE_URL`: every schema, every table, the schema itself, the
`pgmigrations` table (so a restore knows which migration it is at), sequences, constraints,
triggers and functions. One `pg_dump` in custom format, plus a JSON manifest.

Measured on 2026-12-15 against a database migrated to `0019_image_cleanup` and seeded:

| Fact             | Value                                         |
| ---------------- | --------------------------------------------- |
| tables           | 71 (70 in `public`, 1 in `vdv_internal`)      |
| rows             | 162 (development seed, not production volume) |
| dump size        | 294.7 KiB                                     |
| backup duration  | 124 ms                                        |
| restore duration | 184 ms into a throwaway database              |

Those numbers are the seed data, so they say nothing about production size. They are recorded
because a restore time has to start somewhere, and the drill below replaces them with real ones.

A dump contains everything the database holds: password hashes, `auth_sessions` rows, contact
messages, everything. A backup file is as sensitive as the database itself.

## What is not backed up

- **The host's files outside the database.** Uploaded images that live on disk are not in the
  dump. Cloudflare R2 holds the image bytes when `R2_*` is configured; the database holds the
  records.
- **Environment files and secrets.** They are configuration, not data. Losing them is a separate
  recovery step (regenerate `JWT_ACCESS_SECRET`, re-enter provider keys).
- **Point-in-time history.** There is no WAL archiving, so the restore point is the last dump.

## Schedule and RPO

| Item        | Value                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------ |
| Frequency   | one backup per day, 02:00 UTC                                                              |
| RPO         | 24 hours: a failure loses at most the day since the last dump                              |
| RTO         | 60 minutes for a full restore, measured restore time plus 30 minutes of setup and checking |
| First copy  | `BACKUP_DIR` on the host that runs the backup                                              |
| Second copy | off-host storage, an operator step (see gaps)                                              |

The timer is not part of the repository, because CI has no access to the production database and a
backup taken in CI would be a backup of a throwaway database. The cron line is in the README; it
is an operator setup step, and until it is installed the RPO above is not being met.

## Retention

- **30 days.** Every backup is kept for 30 days, then deleted by the retention pass.
- **The newest 7 are never deleted**, whatever their age. A month of failed backups must not be
  able to leave the project with nothing.
- **The backup just written is never deleted** in the same run that writes it.
- Retention is a property of the directory. Run the backup with the same `--out` every day, or the
  old files stop being aged out.
- Deleting a backup early is a decision for the owner, not for a script run. Changing the 30 days
  or the newest-7 floor needs the owner's word.

## Storage and access

- `BACKUP_DIR` is the operator's choice: a mounted volume, a separate disk, anywhere that survives
  the database host dying.
- Dumps and manifests are written mode `0600`.
- The directory is readable only by the account that runs the backup.
- Copies taken off-host keep the same rule: they are production data, not build artefacts. Never
  attach a dump to a chat, a ticket or a pull request, and never put one in the repository (the
  repository is public).
- The connection string is never written into a manifest or a log. The scripts print it with the
  password replaced.

## Verification

Three layers, all of them runnable without a paid service:

1. **Every backup checks itself.** Before the manifest is written, the script re-reads the dump it
   just wrote and records each table's COPY-block sha256, its row count and an md5 of the same rows
   computed in SQL. A dump that does not carry a table the database has is refused rather than
   written as a backup.
2. **A freshness and integrity check after the backup window.** Once a day, after the backup has
   had time to run:

   ```bash
   pnpm verify:backup --latest "$BACKUP_DIR" --max-age-hours 26
   ```

   A backup older than 26 hours, or one whose file no longer matches its manifest, fails with exit
   code 1. That is the alert condition: a day without a good backup.

3. **A restore drill once a month**, and before any risky migration:

   ```bash
   pnpm restore:backup --latest "$BACKUP_DIR" --scratch
   ```

   It restores into a throwaway database, compares every table's row count and content md5 with the
   manifest, checks the migration head, and drops the database again. A drill that fails is an
   incident, not a chore.

On top of that, the Database job in CI runs the whole path (dump, restore, compare, verify, a
scratch restore) on every push, so the scripts cannot rot without a red job.

## When a backup fails

1. Read the exit code and the message: `1` is a failed check or a failed dump, `2` is a usage
   mistake, which will fail again the same way.
2. Run it again once. A lock timeout or a dropped connection clears.
3. If it fails twice, the newest backup is still the previous day's. Run the verify and the
   drill against it, so what the project actually has is known rather than assumed.
4. Tell the owner: the state of the newest good backup, what failed, and what it means for the
   RPO. Do not wait for the next scheduled run to say it.

## Cost

$0. `pg_dump`, `pg_restore` and `psql` are the PostgreSQL client tools the project already
installs; the dump is a file. No snapshot service, no storage subscription, no paid tier.

## Current gaps

Recorded so nobody assumes they are handled:

- **No timer is installed yet.** The daily run is an operator step until a cron entry or systemd
  timer exists on the host that holds the production database.
- **No off-host copy is automated.** The dump lands in `BACKUP_DIR`; copying it somewhere else is
  a manual step, and until it happens a single host failure takes the database and its backups.
- **No PITR.** The RPO is 24 hours, not minutes.
- **No automated alerting.** The freshness check prints and exits; something has to run it and
  read the exit code.
