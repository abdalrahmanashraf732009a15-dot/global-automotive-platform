# Clean-clone verification (Stage 03, J7)

> **خلاصة عربية:** تحقق نسخة نظيفة في المرحلة 03: كل أمر شُغّل على clone جديد مع نتيجته، وأسرار محجوبة.

Run on 2026-12-04 in a Linux sandbox (Node 22.23.5, pnpm 10.9.0) from a fresh
`git clone --branch feat/s03-j7-assurance` of commit `680aaad` into `/tmp/clean`,
no pre-existing `node_modules`, an empty PostgreSQL 16 database `gap_clean`, and
no Redis (the rate limiter falls back to its in-memory store). Secrets are
redacted; the JWT secret was generated fresh in that shell and never printed.

| #   | Command                                                             | Result                                                                                                                                                                                                                                                               |
| --- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `git clone --branch feat/s03-j7-assurance <repo> /tmp/clean`        | ok                                                                                                                                                                                                                                                                   |
| 2   | `corepack enable`                                                   | ok                                                                                                                                                                                                                                                                   |
| 3   | `cp .env.example .env` + set `JWT_ACCESS_SECRET`, `DATABASE_URL`    | ok                                                                                                                                                                                                                                                                   |
| 4   | `pnpm install --frozen-lockfile`                                    | ok, 6.0 s                                                                                                                                                                                                                                                            |
| 5   | `set -a; . ./.env; set +a`                                          | ok                                                                                                                                                                                                                                                                   |
| 6   | `pnpm db:migrate:deploy`                                            | `Migrations complete!`                                                                                                                                                                                                                                               |
| 7   | `pnpm db:seed`                                                      | `seeded vehicles: 5`                                                                                                                                                                                                                                                 |
| 8   | `pnpm --filter @gap/api dev`                                        | `GET /health` -> `200`                                                                                                                                                                                                                                               |
| 9   | `pnpm --filter @gap/web dev`                                        | `/ar` -> `200`, `/en` -> `200`                                                                                                                                                                                                                                       |
| 10  | `curl -s localhost:4000/vehicles` (`.total`)                        | `5`                                                                                                                                                                                                                                                                  |
| 11  | `node apps/api/scripts/seed-test-users.mjs`                         | created `admin@example.test` (admin), `moderator@example.test` (moderator), `user1`, `user2`; passwords printed once, redacted here                                                                                                                                  |
| 12  | `psql "$DATABASE_URL" -tAc "select u.email, array_agg(r.code) ..."` | `admin@example.test\|{admin}` and the three other rows as expected                                                                                                                                                                                                   |
| 13  | `pg_dump "$DATABASE_URL" --format=custom --no-owner --file=...`     | **FAILED**: `pg_dump` client is 14.24, server is 16.4 -> `aborting because of server version mismatch`. The runbook now carries the version rule. The dump/restore steps were **not verified** in this environment (no PostgreSQL 16 client available without root). |

Steps 1-10 took under one minute on a warm pnpm store.

Nothing else in the runbooks failed. One doc fix came out of this run:
`backup-and-restore.md` now states the client/server major-version rule.
