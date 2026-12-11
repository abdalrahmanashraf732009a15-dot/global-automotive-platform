# Database: apply a migration, roll back, verify

> **خلاصة عربية:** تشغيل الترحيل والتراجع والتحقق: الأوامر، وما يُتوقع من كل أمر، وكيف تفحص حالة المخطط، وما تفعله لو فشل ترحيل.

Migrations live in `packages/db/migrations` as SQL files, run by `node-pg-migrate`.
Never edit a migration that has been applied anywhere: add a new one.

## Apply (the normal path)

```bash
set -a; . ./.env; set +a
pnpm db:migrate:deploy
```

Expected: `Migrations complete!` and no error. Re-running is safe: nothing is applied twice.

## Roll back

```bash
# roll back one migration
pnpm --filter @gap/db exec node-pg-migrate down -m migrations --migration-file-language sql --count 1
# roll back everything (used by the rollback test)
pnpm db:rollback:test
```

`pnpm db:rollback:test` is the safest check: it takes the schema down to zero
tables, brings it back up, and compares the schema fingerprint. Expected output
ends with `rollback test passed` and the same fingerprint before and after.

## Check the schema state

```bash
psql "$DATABASE_URL" -c "select name from pgmigrations order by id desc limit 5;"
psql "$DATABASE_URL" -c "\dt"
```

Expected: the newest migration at the top; `\dt` lists the tables of schema v1.3.1.

## If a migration fails

1. Read the error: `node-pg-migrate` prints the file and the SQL error.
2. `select * from pgmigrations order by id desc limit 1;` shows the last applied one.
3. Fix by adding a new migration; if the failed one half-applied, run `pnpm db:rollback:test`
   on a scratch database first, then decide. Never hand-edit `pgmigrations`.
