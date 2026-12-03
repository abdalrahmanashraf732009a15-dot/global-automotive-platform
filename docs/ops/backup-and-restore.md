# Backup and restore a local database

Plain `pg_dump` / `pg_restore` against the database in `DATABASE_URL`. Works the
same against a local PostgreSQL 16 and a hosted one.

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
