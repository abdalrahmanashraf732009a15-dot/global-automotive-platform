# Global Automotive Platform

Stage 02: technical foundation and proof. **Status: NOT APPROVED.** Only the owner can approve a stage.

## What exists now (checked by running it)

| Area                                 | Where                            | Check command                     | Last result (2026-12-03, local)                     |
| ------------------------------------ | -------------------------------- | --------------------------------- | --------------------------------------------------- |
| Database schema v1.3.1 as migrations | `packages/db/migrations`         | `pnpm db:rollback:test`           | down to 0 tables and up again, same fingerprint     |
| 51 constraint tests                  | `packages/db/tests`              | `pnpm test:db`                    | 51/51 passed                                        |
| Seed: 5 vehicles with source links   | `packages/db/seed/vehicles.json` | `pnpm --filter @gap/db test:seed` | 7 checks passed                                     |
| API (NestJS)                         | `apps/api`                       | `pnpm --filter @gap/api test`     | 37 tests, coverage 98.8% statements, 94.6% branches |
| OpenAPI document                     | `docs/api/openapi.json`          | `pnpm --filter @gap/api openapi`  | generated from code                                 |

Not built yet: web app, UI package, 3D studio, Lighthouse and axe checks. See `docs/` for the plan and for what is unverified.

## Requirements

- Node 22, pnpm 10.9 (`corepack enable` picks the pinned version)
- PostgreSQL 16 (Docker: `docker compose up -d`, or any local server)

## First run

```bash
cp .env.example .env            # then edit secrets; never commit .env
pnpm install
docker compose up -d            # PostgreSQL 16 and Redis 7
set -a; . ./.env; set +a        # the db scripts read DATABASE_URL from the environment
pnpm db:migrate:deploy
pnpm db:seed
CREATE_USER_PASSWORD='choose-12-or-more-chars' pnpm --filter @gap/api create-user -- you@example.com admin
pnpm --filter @gap/api dev      # http://localhost:4000, docs at /docs
```

Docker was not available in the build sandbox, so `docker-compose.yml` is **untested**. The tests ran against a real PostgreSQL 16.4 started without Docker.

## Layout

```
apps/api         NestJS API
packages/db      migrations, seed, constraint tests, rollback test
packages/config  shared tsconfig and colour tokens
docs/            decisions, API document, reports
```

## Rules this repo follows

- Free tiers only. No paid service is used.
- Every image or 3D asset has a licence record: CC0, CC-BY or self-made only.
- A number is either MEASURED (device, date, method) or labelled PROPOSED.
- Seed values are only numbers printed in the cited manufacturer document. Unknown stays empty (NULL).

See `CONTRIBUTING.md` and `SECURITY.md`.
