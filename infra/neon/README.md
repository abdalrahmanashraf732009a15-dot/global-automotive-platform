# Neon: the free Postgres project for `vision-prod`

This folder is the owner's setup sheet for the database, plus a single-file bootstrap of the
schema. It holds no credential, creates no account and runs nothing.

Read it once, when the project is created. `infra/neon/schema.sql` is the only other file.

## What the free plan gives (checked 2026-12-12)

Source: <https://neon.com/pricing>, read on 2026-12-12. These are Neon's numbers, not ours, and
they can change; read the page again before relying on them.

| Item        | Free plan                                             |
| ----------- | ----------------------------------------------------- |
| Projects    | 100                                                   |
| Storage     | 1 GB per project                                      |
| Compute     | 100 CU-hours per project, sizes up to 2 CU (8 GB RAM) |
| Egress      | 5 GB per project                                      |
| Credit card | not required                                          |

The programme's rule is $0, so the project has to stay inside these numbers. Nothing in this
repository measures them; the Neon console does. If the database approaches 1 GB, the answer is
to store less, or to bring the plan decision back to the owner. A paid upgrade is not a step an
agent may take.

## Owner steps

1. **Sign in to Neon with the project's official Google account**
   (`abdalrahmanashraf732009a15@gmail.com`, the account that holds the project's Drive folder).
   Not a second identity, and not an account an agent creates.
2. **Create the project** named `vision-prod`. Choose the region at creation, because it is a
   one-time choice: put the database in the same city as the web host, so a page request does not
   cross an ocean. `vercel.json` names `fra1` (Frankfurt) for the web app, so a Neon region in
   Frankfurt keeps the two together. If most visitors turn out to be in the Gulf, Singapore is
   the other candidate. This is a recommendation, not a measurement: no latency from Egypt or the
   Gulf was measured for this change.
3. **Copy the connection string.** Take the direct host, the one without `-pooler` in it, for
   `DATABASE_URL`: `node-pg-migrate` takes an advisory lock and runs DDL, and that is what a
   direct connection is for. Keep `sslmode=require` in the string. If the API is later pointed at
   the pooled host, prepared statements are the thing to check first.
4. **Send the string through the vault link**, not through chat, not in a file, not in a pull
   request comment. The link is a one-time page; the value goes into the secret store and is used
   from there.
5. **Create the schema**, by one of the two routes below.
6. **Record the project name, region and Postgres major version** in `docs/reports/`. No secret
   goes there.
7. **When the API has a host**, add the same value to that host's environment: preview scope
   first, production later and only on the owner's word.

## Creating the schema: two routes

### Route A: the migrations (supported)

```bash
DATABASE_URL='postgresql://...' pnpm db:migrate:deploy
```

`node-pg-migrate` applies `packages/db/migrations/0001` to `0008` in order and records each one
in its own `pgmigrations` table. This is the path CI uses (the `database` job in
`.github/workflows/ci.yml`), and the only path that stays correct as migrations are added.

### Route B: one paste of `schema.sql`

Open the project's SQL editor and run `infra/neon/schema.sql`. One transaction, 64 tables, and
the same ledger rows the tool would write, so a later `pnpm db:migrate:deploy` applies nothing
instead of failing on a type that already exists.

Use it when the whole schema on one screen is easier to review, or when there is no Node
toolchain at hand. It is generated, not written: each section is the Up half of the migration
named above it, byte for byte, and the header records the source commit.

## What `schema.sql` is and is not

- It is a **generated consolidation**: `0001` to `0008`, Up halves only, in order. Down sections
  are not included.
- It is **not a migration**. It sits outside `packages/db/migrations`, so `node-pg-migrate` never
  reads it, and no CI job runs it.
- It is **verified as a copy**: the build recorded a sha256 for every section and then re-read
  the finished file, extracting each section back out and comparing it with its migration. The
  file creates 64 tables.
- It was **not executed against a PostgreSQL server** in this change. No database was created, so
  the first real run is the owner's. The whole file is one transaction, so a failure stops it at
  the first bad statement rather than leaving half a schema behind.

## What is deliberately absent

- No account, project, database or connection.
- No credential, not even a placeholder that could be mistaken for a real one.
- No CI wiring, no `docker-compose.yml` change, no driver change in `apps/api`.
- No edit to `packages/db/migrations`, `packages/db/src` or the seed.

## Undoing this

The folder is documentation and one generated script; deleting it changes nothing else. A
database created by Route B is dropped in the Neon console. The local `docker-compose.yml`
database is untouched by both routes.
