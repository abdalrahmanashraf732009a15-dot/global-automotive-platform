# Preview database migrations

A preview deployment reads its own database, and that database needs the schema the branch
expects. This note describes how a migration reaches it and how to recover from one.

## What runs it

`.github/workflows/preview-migrate.yml`, started by hand (`workflow_dispatch`). There is no
push trigger, so a branch update cannot migrate a database by accident. The job runs in the
`preview` environment, so the environment's own approval rules apply before any step runs.

Before the job connects, `scripts/ci/preview-oidc-guard.mjs` decides whether it may. It checks
the run's OIDC token signature against GitHub's published keys, then the claims (`iss`, `aud`,
`sub`, `repository`, `repository_id`, `event_name`, `ref`, `sha`, `environment`, `exp`, `nbf`),
and then the connection string against the preview database-identity allowlist
(`host:port/database` entries; a bare host is malformed and refused, because
preview and production can share a host). An identity that is not on the
allowlist is refused, and so is an empty allowlist. The guard prints every reason it refuses
and the job stops before `pnpm db:migrate:deploy`.

The allowlist comes from the `PREVIEW_DB_ALLOWED_HOSTS` repository variable
(comma-separated `host:port/database` identities, despite the historical name), and the connection
string from the `preview` environment's `PREVIEW_DATABASE_URL`. Neither lives in this repository.

## Running it

1. Dispatch `Preview migrate` on the branch whose preview you are fixing.
2. Type `migrate-preview` in the confirmation field.
3. Read the guard output. If it refused, fix the reason it named rather than re-running.

## Undoing one

Migrations are forward-only, and a preview database is disposable: the recovery path is to
reset the preview database and re-run migrations from the start. `pnpm --filter @gap/db
test:rollback` proves the forward path still applies cleanly on an empty database; run it before
dispatching a new migration.

## What this does not cover

- Production. `main` has its own workflow and its own approval; this one refuses any host that
  is not on the preview allowlist.
- Data. A preview database holds seeded test data. Restoring production data into it is not
  part of this flow and is not supported by these scripts.
