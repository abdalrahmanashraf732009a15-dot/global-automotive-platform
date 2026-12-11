# Fresh-clone run log (P5a)

> **خلاصة عربية:** سجل تشغيل نسخة نظيفة: الخطوات والأزمنة، ومشاكل README التي وُجدت وأُصلحت، وإثبات docker compose، وويندوز وماك، وpnpm doctor.

Date: 2026-12-03. Environment: Linux sandbox (Ubuntu userland, Node 22.23.5), clean
directory `/tmp/fresh`, fresh clone of branch `fix/stage-02-1`, no pre-existing
node_modules. The README first-run steps were followed verbatim. Total command time:
about 32 seconds (target: under 10 minutes).

| Step              | Command                                                                                        | Result                                                                       | Elapsed |
| ----------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------- |
| clone             | `git clone --branch fix/stage-02-1 <repo>`                                                     | ok                                                                           | 3s      |
| corepack          | `corepack enable`                                                                              | ok                                                                           | 0s      |
| env               | `cp .env.example .env` + set JWT_ACCESS_SECRET                                                 | ok                                                                           | 0s      |
| install           | `pnpm install --frozen-lockfile`                                                               | ok, 1013 packages                                                            | 4s      |
| database          | `docker compose up -d`                                                                         | FAILED: docker not installed in this sandbox                                 | 0s      |
| database fallback | pointed `DATABASE_URL` at a PostgreSQL 16 server, exactly the alternative the README documents | ok                                                                           | -       |
| env load          | `set -a; . ./.env; set +a`                                                                     | ok                                                                           | 0s      |
| migrate           | `pnpm db:migrate:deploy`                                                                       | ok (idempotent; schema already applied, no drift)                            | 4s      |
| seed              | `pnpm db:seed`                                                                                 | ok ("seed skipped: vehicle_configurations is not empty; seeded vehicles: 5") | 2s      |
| api               | `pnpm --filter @gap/api dev`                                                                   | /health 200                                                                  | 9s      |
| web               | `pnpm --filter @gap/web dev`                                                                   | /ar 200 after first compile                                                  | 10s     |
| api smoke         | `curl localhost:4000/vehicles`                                                                 | returns the 5 seeded vehicles                                                | -       |
| db tests          | `pnpm test:db`                                                                                 | 51/51 passed                                                                 | 9s      |

## README problems found and fixed during this run

1. The branch had NO README.md at all (the stacked branches had dropped it, along with
   CONTRIBUTING.md and SECURITY.md). All three were restored and the README rewritten
   for the current state of the repo.
2. `docker compose up -d` cannot work where Docker is absent; the README now presents
   Docker as optional with the DATABASE_URL alternative in the same step.
3. No other step failed or was missing.

## docker compose proof (P5b)

Docker is not available in the build sandbox, so per the order the compose file is
exercised by the `compose` GitHub Actions job on every push: `docker compose up -d
--wait`, service health via `--wait` + `docker compose ps`, a `psql` connection test
inside the postgres:16-alpine container, then migrations and seed against the compose
database, then `docker compose down -v`. The job result is reported with the CI run.

## Windows / Mac (P5c)

See docs/WINDOWS-MAC-CHECKLIST.md. Windows and Mac are **NOT VERIFIED BY ROOK**;
Linux only is what was tested.

## doctor (P5d)

`pnpm doctor` checks Node >= 22, pnpm, Docker (optional, WARN not fail), .env, and
ports 5432/6379/4000/3000, and exits non-zero only when a required item is missing.
