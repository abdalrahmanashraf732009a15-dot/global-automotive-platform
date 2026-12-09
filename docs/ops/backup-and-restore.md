# Backup and restore a local database

Plain `pg_dump` / `pg_restore` against the database in `DATABASE_URL`. Works the
same against a local PostgreSQL 16 and a hosted one.

> **Version rule (learned during the J7 clean-clone run):** the `pg_dump` client
> must be the same major version as the server, or newer. A PostgreSQL 14 client
> against a 16 server fails with
> `server version: 16.4; pg_dump version: 14.24 ... aborting because of server version mismatch`.
> Check with `pg_dump --version` and `psql "$DATABASE_URL" -tAc 'show server_version;'`
> and install the matching client (Debian/Ubuntu: `postgresql-client-16`) before backing up.

## Backup

```bash
set -a; . ./.env; set +a
pg_dump "$DATABASE_URL" --format=custom --no-owner --file=backup-$(date +%Y%m%d-%H%M).dump
ls -lh backup-*.dump
```

Expected: a file of a few hundred KB and `pg_dump` exits 0 with no output.

## Restore into a fresh database

```bash
# 1. an empty target database
createdb -h 127.0.0.1 -p 5432 -U gap gap_restore
# 2. restore
pg_restore --no-owner --dbname "postgresql://gap@127.0.0.1:5432/gap_restore" backup-YYYYMMDD-HHMM.dump
# 3. check the data is there
psql "postgresql://gap@127.0.0.1:5432/gap_restore" -c "select count(*) from vehicle_configurations;"
```

Expected: `pg_restore` exits 0 (it may print nothing), the count equals the source
database (`select count(*) from vehicle_configurations;` on the source).

## Verify a restore properly

```bash
psql "postgresql://gap@127.0.0.1:5432/gap_restore" -c "select count(*) from vehicles;" -c "select count(*) from users;" -c "select name from pgmigrations order by id desc limit 1;"
```

Expected: same counts as the source, and the newest migration name matches. If the
API is pointed at the restored database it starts without running migrations
(`pnpm --filter @gap/api dev` and `curl localhost:4000/health`).

`tools/ops/restore-verify.sh` does this for the whole database instead of the three tables above:
it restores the dump into a scratch database, compares the set of base tables and every table's
row count against the source, compares the newest migration, and fails on any difference or when
the source has no rows at all. Since 2026-12-09 that is every table, not four named ones.
