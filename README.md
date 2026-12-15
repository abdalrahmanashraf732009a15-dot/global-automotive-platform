# Global Automotive Platform

Stage 02: technical foundation and proof. **Status: NOT APPROVED.** Only the owner can approve a stage.

## What exists now (checked by running it)

| Area                                 | Where                              | Check command                           | Result                                                                      |
| ------------------------------------ | ---------------------------------- | --------------------------------------- | --------------------------------------------------------------------------- |
| Database schema v1.3.1 as migrations | `packages/db/migrations`           | `pnpm db:rollback:test`                 | down to 0 tables and up again, same fingerprint                             |
| 145 constraint tests                 | `packages/db/tests`                | `pnpm test:db`                          | 145/145 passed                                                              |
| Seed: 5 vehicles with source links   | `packages/db/seed/vehicles.json`   | `pnpm --filter @gap/db test:seed`       | 7 checks passed                                                             |
| API (NestJS)                         | `apps/api`                         | `pnpm --filter @gap/api test`           | coverage gate 80%                                                           |
| API contract (OpenAPI 3.1)           | `apps/api/openapi.json`            | `pnpm --filter @gap/api openapi:check`  | committed document matches the code; Swagger UI at `/api/docs`              |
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

## The API contract (OpenAPI 3.1)

`apps/api/openapi.json` is the published contract. It is generated from the controllers and DTOs,
never written by hand, and it is OpenAPI 3.1: a field that may be null is a type union with null
(`type: ["string", "null"]`), and the 3.0 `nullable` keyword is never written. The same document
is what Swagger UI renders at `/api/docs`, and `/api/docs-json` serves it as JSON.

```bash
pnpm --filter @gap/api openapi         # regenerate apps/api/openapi.json from the code
pnpm --filter @gap/api openapi:check   # exit 1 if the committed file and the code disagree
```

Two gates keep the file honest, both inside the `api` job:

- `apps/api/test/contract.spec.ts` regenerates the document from the running app and fails when it
  differs from the committed file, then calls every documented route and validates the response
  against the documented schema, so a route documented with a shape it does not return fails.
- `apps/api/test/openapi.spec.ts` fails if the document misses a route the app serves, or documents
  a route the app does not serve, and checks that Swagger UI is mounted at `/api/docs`.

**A breaking change needs a version bump.** After regenerating and before committing, run

```bash
pnpm --filter @gap/api openapi:breaking -- --base origin/feat/vision-phase-a
```

It compares the working-tree document with the same file at the base ref and exits 1 when a
client-visible break ships without a version bump. A change is breaking when it:

- removes a path, an operation, or a documented response status;
- adds a request body that is required, adds a required request field, or removes a request field
  (the API refuses unknown fields, so a field a client still sends becomes a 400);
- narrows a request enum, changes a field's type, or removes a field from a response;
- removes a parameter, makes an optional parameter required, or puts authentication on a route
  that did not need it.

A new path, a new operation, a new optional field or a new response status is additive and needs no
bump. When a change is breaking, bump `API_VERSION` in `apps/api/src/openapi/spec.ts` and the
version in `apps/api/package.json` in the same commit; the contract suite fails if the two differ.

## Rules this repo follows

- Free tiers only. No paid service is used.
- Every image, font or 3D asset has a licence record naming an allowed licence type (`pnpm check:licenses`, `pnpm validate:licenses`).
- CC-BY-SA is refused everywhere, for images and for 3D: any change to a CC-BY-SA work is a derivative, and ShareAlike would put the whole platform under the same licence. The non-commercial and no-derivative classes are refused too. `tools/licenses/license-policy.json` is the list; migration 0018 is the database half of it.
- A number is either MEASURED (device, date, method) or labelled EMULATED / PROPOSED / NOT MEASURED.
- Seed values are only numbers printed in the cited manufacturer document. Unknown stays empty (NULL).

See `CONTRIBUTING.md` and `SECURITY.md`.
