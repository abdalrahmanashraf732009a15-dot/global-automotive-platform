# ADR-0009: The hosted database is Neon Free

**Deciders:** the supervisor (hosting choice); the owner creates the account and sends the connection string through a secure channel.
**Related:** ADR-0008 (files live in R2, not in the database), ADR-0002 (the collection pipeline writes into this database), ADR-0012 (a data processor the privacy policy must name).

## Status

ACCEPTED - Supervisor decision of 2026-12-12 (order 005, WP3 row 8), on the owner's 15 decisions.

## Context

The application needs a Postgres that a deployed preview can reach. Today it runs Postgres 16 from `docker-compose.yml` on a developer machine, and the database test suite runs against it: `pnpm test:db` is 87/87 after WP1.4. A preview deployment on Vercel cannot reach a container on someone's laptop.

The earlier Neon project was deleted on 2026-12-04, so this is a new account and a new project, not a revival. The alternatives were Supabase's free tier (more surface than the project needs), a paid managed Postgres (excluded by the zero-budget rule), and running the database on the same host as the API (excluded: no free host that keeps a database alive).

## Decision

1. **Neon Free, one project `vision-prod`,** Postgres 16, with the pooled and the direct connection strings both recorded by name in the environment.
2. **The owner creates the account** with the project's own address, creates the project, and sends the connection string through a secure channel. It is stored as the `NEON_DATABASE_URL` secret and never written into a file, a commit, a PR or a chat message.
3. **Migrations run from the repository's migration tool** (node-pg-migrate with raw SQL, D-02-04), against the direct connection, in the same order and with the same files as locally. No schema change is made by hand on the hosted database.
4. **Free-tier limits are treated as limits:** 1 GB storage, 100 CU-hours a month, 5 GB public transfer, auto-suspend on idle. A weekly usage check and an alert at 80% storage are part of the setup, not an afterthought.
5. **No paid upgrade without the owner.** If a limit is reached, the answer is to reduce usage or wait, not to add a card.

## Consequences

- Preview deployments get a reachable database at no cost, and the same migration files produce the same schema locally and hosted.
- Auto-suspend means the first query after an idle period is slow. Any latency number measured against a cold Neon instance is not the site's performance, and has to be labelled as such.
- 1 GB is enough for text data and not for pictures or models, which is why ADR-0008 exists. The two limits are separate and both are tight.
- The database holds real user accounts eventually (ADR-0014), so the connection string is a production secret and the free tier's backup story is thin. A backup decision is required before public registration opens, and is not taken here.
- Local development keeps using the container. Nothing about this ADR forces every developer onto Neon.

## What this ADR does not decide

- Whether preview branches get their own Neon branch database.
- The connection-pooling strategy for serverless functions.
- The backup and restore procedure, and the retention window.
- Which region the project lives in.

## Source

Order 005 of 2026-12-12, §2 WP2.1 (project name, free-tier limits, owner actions, monitoring) and §3 WP3 row 8. Repository facts: `docker-compose.yml`, `docs/DECISIONS-STAGE-02.md` D-02-04, and the 87/87 database suite recorded for WP1.4. The owner's file `VISION-Phase-1.txt` is cited by the order and is not in the repository.

## Date

2026-12-12
