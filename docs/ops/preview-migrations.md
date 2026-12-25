# Preview database migrations

A preview deployment gets its own database, and that database needs the same schema the code
expects. This note describes how a migration reaches it, and how to undo one.

## What runs it

`.github/workflows/preview-migrate.yml`, started by hand (`workflow_dispatch`). Nothing else
can reach a preview database: there is no push trigger, and the job runs in the `preview`
environment, so the environment's own approval rules apply before any step executes.

Before the job connects, `scripts/ci/preview-oidc-guard.mjs` decides whether it may:

- the OIDC token GitHub issued to this run must name this repository, the `gap-preview-migrate`
  audience, the `workflow_dispatch` event, and an allowed ref;
- the connection string must not be local and must not match a known production host;
- the run must carry the confirmation phrase, so a dispatch with the default inputs does nothing.

The guard prints every reason it refuses. A refusal is not a warning: the job stops before
`pnpm db:migrate:deploy`.

## Running it

1. Dispatch `Preview migrate` from the Actions tab, on the branch whose preview you are fixing.
2. Type `migrate-preview` in the confirmation field.
3. Read the guard output. If it refused, fix the reason it named rather than re-running.

## Undoing one

Migrations in `packages/db/migrations` are forward-only, and a preview database is disposable:
the recovery path is to reset the preview database and re-run migrations from the start, not to
write a down migration under time pressure. `pnpm --filter @gap/db test:rollback` proves the
forward path still applies cleanly on an empty database; run it before dispatching if the
migration is new.

## What this does not cover

- Production. `main` has its own workflow and its own approval; this one refuses a production
  host outright.
- Data. A preview database holds seeded test data. Restoring production data into it is not
  part of this flow and is not supported by these scripts.
