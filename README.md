# Global Automotive Platform

Stage 02: technical foundation and proof. **Status: NOT APPROVED.** Only the owner can approve a stage.

## What exists now (checked by running it)

| Area                                 | Where                              | Check command                           | Result                                                                      |
| ------------------------------------ | ---------------------------------- | --------------------------------------- | --------------------------------------------------------------------------- |
| Database schema v1.3.1 as migrations | `packages/db/migrations`           | `pnpm db:rollback:test`                 | down to 0 tables and up again, same fingerprint                             |
| 87 constraint tests                  | `packages/db/tests`                | `pnpm test:db`                          | 87/87 passed                                                                |
| Seed: 5 vehicles with source links   | `packages/db/seed/vehicles.json`   | `pnpm --filter @gap/db test:seed`       | 7 checks passed                                                             |
| API (NestJS)                         | `apps/api`                         | `pnpm --filter @gap/api test`           | coverage gate 80%                                                           |
| Web app (Arabic RTL + English)       | `apps/web`                         | `pnpm --filter @gap/web build`          | Home, Cars, Car detail, /studio                                             |
| UI package + Storybook               | `packages/ui`                      | `pnpm --filter @gap/ui build-storybook` | 14 components with AR/EN stories                                            |
| 3D studio (EMULATED numbers)         | `apps/web/src/app/[locale]/studio` | `?measure=1` on /studio                 | software WebGL only; real-device run is the owner's task                    |
| Licence gate                         | `docs/licenses/3d-models.json`     | `pnpm check:licenses`                   | every asset file is listed and every record names an allowed licence type   |
| CI                                   | `.github/workflows/ci.yml`         | every push/PR                           | quality, database, API, web build, axe WCAG 2.2, Lighthouse, docker compose |

## Requirements

- Node 22 and pnpm 10.9 (`corepack enable` picks the pinned version)
- PostgreSQL 16 (Docker: `docker compose up -d`, or any PostgreSQL 16 server)
- Docker is optional and only used for the local database. `pnpm doctor` checks your machine.

## First run

```bash
corepack enable
cp .env.example .env
# put a real secret in .env: node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
pnpm install
docker compose up -d            # or: point DATABASE_URL in .env at any PostgreSQL 16
set -a; . ./.env; set +a
pnpm db:migrate:deploy
pnpm db:seed
CREATE_USER_PASSWORD='choose-12-or-more-chars' pnpm --filter @gap/api create-user -- you@example.com admin
pnpm --filter @gap/api dev      # http://localhost:4000
pnpm --filter @gap/web dev      # http://localhost:3000/ar and /en
```

## Layout

```
apps/api         NestJS API
apps/web         Next.js 15 web app (next-intl, AR/EN)
packages/db      migrations, seed, constraint tests, rollback test
packages/ui      design tokens + components + Storybook
packages/config  shared tsconfig
tools/           3D pipeline, licence check, doctor
docs/            decisions, reports, evidence, licence table
```

## Rules this repo follows

- Free tiers only. No paid service is used.
- Every image, font or 3D asset has a licence record naming an allowed licence type (`pnpm check:licenses`, `pnpm validate:licenses`).
- CC-BY-SA is refused everywhere, for images and for 3D: any change to a CC-BY-SA work is a derivative, and ShareAlike would put the whole platform under the same licence. The non-commercial and no-derivative classes are refused too. `tools/licenses/license-policy.json` is the list; migration 0018 is the database half of it.
- A number is either MEASURED (device, date, method) or labelled EMULATED / PROPOSED / NOT MEASURED.
- Seed values are only numbers printed in the cited manufacturer document. Unknown stays empty (NULL).

See `CONTRIBUTING.md` and `SECURITY.md`.
