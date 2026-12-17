# Global Automotive Platform (VISION)

A bilingual automotive catalogue and modification studio: Arabic first (RTL) with an English
mirror, specifications per model that carry their own source, comparison, a 3D studio, dealers,
workshops, and an admin console. The product name is VISION; the repository keeps its first name,
`global-automotive-platform`.

**Status: private phase, not launched.** Both apps refuse public mode until an explicit flag
asserts that licensed assets have replaced the placeholders, and they refuse a production origin
while the phase is private (`apps/api/src/config/phase.ts`, `apps/web/scripts/check-phase.mjs`).
There is no public sign-up: an account is created with `pnpm --filter @gap/api create-user`. Only
the owner approves a stage, and a merge needs `merge-approved` on the exact head SHA.

## Quick start

Five minutes to a running site. The full day-one path, with the output every step prints, is
[docs/ONBOARDING.md](docs/ONBOARDING.md).

```bash
corepack enable                    # pnpm 10.9.0, pinned in package.json
cp .env.example .env               # then set JWT_ACCESS_SECRET (32+ random characters)
pnpm install --frozen-lockfile
docker compose up -d               # PostgreSQL 16 + Redis 7, or point DATABASE_URL at your own PG 16
set -a; . ./.env; set +a
pnpm db:migrate:deploy             # expect: Migrations complete!
pnpm db:seed                       # expect: seeded vehicles: 5
pnpm --filter @gap/api dev         # http://localhost:4000/health
pnpm --filter @gap/web dev         # http://localhost:3000/ar, /en
```

## What runs today (measured, not claimed)

Every row was run on a clone of `feat/vision-phase-a` at `22e8f110`, 2026-12-15, on Node 22.24.0,
pnpm 10.9.0 and PostgreSQL 16.4.

| Area                   | Command                                       | Result                                                                              |
| ---------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------- |
| Install                | `pnpm install --frozen-lockfile`              | 966 packages resolved, `Done in 9.4s`                                               |
| Migrations             | `pnpm db:migrate:deploy`                      | `Migrations complete!` (23 files: 0001–0016, 0018, 0019, 0022–0026)                 |
| Seed                   | `pnpm db:seed`                                | `seeded vehicles: 5`, 16 pictures, 10 companies, 12 outreach touches                |
| Constraint tests       | `pnpm test:db`                                | `constraint tests: 156/156 passed`                                                  |
| Trigger mutation tests | `pnpm --filter @gap/db test:mutations`        | every disabled guard caught; baseline and restore clean                             |
| Migration rollback     | `pnpm db:rollback:test`                       | up, down to 0 tables, up again: identical schema fingerprint                        |
| Backup and restore     | `pnpm --filter @gap/db test:backup-restore`   | schema fingerprint identical, every table's content hash identical                  |
| Generated DB types     | `pnpm db:types` then `git diff --exit-code …` | regenerated file identical to the committed one                                     |
| API                    | `pnpm --filter @gap/api test`                 | 29 suites, 284 passed, 1 skipped, coverage gate 80% met                             |
| API contract           | `pnpm --filter @gap/api openapi:check`        | `apps/api/openapi.json matches the code (OpenAPI 3.1.0)`; Swagger UI at `/api/docs` |
| API up                 | `pnpm --filter @gap/api dev` + `GET /health`  | `{"status":"ok","database":"up","build":"dev",…}`                                   |
| Web up                 | `pnpm --filter @gap/web dev`                  | `/ar` 200, `/en` 200, `/ar/cars` 200                                                |
| Ingestion tests        | `pnpm test:ingestion`                         | 22 passed                                                                           |
| Image pipeline tests   | `pnpm test:images`                            | 35 passed                                                                           |
| Web unit tests         | `pnpm test:unit`                              | 103 passed                                                                          |
| The pre-push gate      | `pnpm verify`                                 | green: lint, format, types, tests, contrast (25 pairings), licences, legal          |

The full check list, including the jobs that are red on purpose, is under
[Checks](#checks) below.

## Stack

| Layer     | What                                                                                 | Where                                                        |
| --------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Web       | Next.js 15 (App Router), React 19, next-intl 4, `@gap/ui` components                 | `apps/web`                                                   |
| API       | NestJS 11, `pg` with typed raw SQL, JWT + Argon2id, helmet, throttler                | `apps/api`                                                   |
| Database  | PostgreSQL 16, raw-SQL migrations with Up and Down, 0001–0016, 0018, 0019, 0022–0026 | `packages/db`                                                |
| UI        | Design tokens, components, Storybook 8 stories in AR and EN                          | `packages/ui`                                                |
| 3D studio | three.js 0.170, GLB + KTX2 assets with an LOD policy                                 | `apps/web/src/app/[locale]/studio`, `apps/web/public/models` |
| Data      | Python dataset tools, TypeScript ingestion from NHTSA vPIC                           | `data/`, `tools/dataset`, `scripts/ingestion`                |
| Checks    | GitHub Actions: 8 jobs, one evidence trail per gate                                  | `.github/workflows`                                          |

Nothing paid is used anywhere: the database is local PostgreSQL 16, the CI is GitHub Actions on the
free plan, the fonts and 3D models are openly licensed and recorded in `docs/licenses/`.

## Repository layout

```
apps/api          NestJS API: auth, vehicles, search, media, currency, contact, admin, parts, builds
apps/web          Next.js app: [locale] routes, AR default and RTL, messages/, e2e/, public/models
packages/db       migrations (0001-0016, 0018, 0019, 0022-0026), seed, constraint/mutation/rollback/backup tests, generated types
packages/ui       design tokens and components, Storybook
packages/config   shared tsconfig
data/             the canonical vehicle dataset: one JSON per model, exports, coverage
scripts/          ingestion, images, 3D, company registry, search, vdv verification, CI helpers
tools/            dataset gates (Python), licence checks, legal gate, i18n/bidi, doctor, 3D pipeline
docs/             decisions, ADRs, architecture, ops, evidence, reports, licences, legal drafts
```

## Documentation

| Document                                                                                   | What it answers                                                     |
| ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| [docs/ONBOARDING.md](docs/ONBOARDING.md)                                                   | Day one: prerequisites, setup, first checks, first pull request     |
| [ARCHITECTURE.md](ARCHITECTURE.md)                                                         | The pieces, the data flow, the invariants, what fails closed        |
| [CONTRIBUTING.md](CONTRIBUTING.md)                                                         | Branch names, commits, the pull-request shape, migrations, licences |
| [docs/adr/README.md](docs/adr/README.md)                                                   | Every decision record in the repo, where it lives, and its status   |
| [docs/architecture/decisions.md](docs/architecture/decisions.md)                           | The M1 decision log, D1–D14, with the evidence behind each one      |
| [docs/architecture/data-dictionary.md](docs/architecture/data-dictionary.md)               | Tables, columns and foreign keys, generated from the schema         |
| [docs/migrations-numbering.md](docs/migrations-numbering.md)                               | The migration number register and the rules that go with it         |
| [apps/api/openapi.json](apps/api/openapi.json)                                             | The API contract (OpenAPI 3.1); Swagger UI at `/api/docs`           |
| [docs/api/versioning.md](docs/api/versioning.md)                                           | The URL version, what breaks it, and the deprecation policy         |
| [docs/ops/local-setup.md](docs/ops/local-setup.md)                                         | Local setup as it was verified in Stage 03                          |
| [docs/ops/database-migration-and-rollback.md](docs/ops/database-migration-and-rollback.md) | How to migrate, roll back, and restore                              |
| [docs/ops/backup-and-restore.md](docs/ops/backup-and-restore.md)                           | The backup and restore procedure and its test                       |
| [docs/ops/backup-policy.md](docs/ops/backup-policy.md)                                     | What is backed up, where, how often, and what is kept               |
| [docs/ops/disaster-recovery.md](docs/ops/disaster-recovery.md)                             | What to do when the database or a host is lost                      |
| [docs/architecture/image-licensing.md](docs/architecture/image-licensing.md)               | Which pictures a page may show, and why                             |
| [data/README.md](data/README.md)                                                           | The dataset's rules: every value has a source, `NULL` beats a guess |
| [scripts/ingestion/README.md](scripts/ingestion/README.md)                                 | What the ingestion pipeline writes, and what it refuses to write    |
| [docs/legal/README.md](docs/legal/README.md)                                               | The legal drafts, their DRAFT banner, and what blocks publication   |
| [SECURITY.md](SECURITY.md)                                                                 | Secrets, hashing, sessions, how to report a vulnerability           |
| [CHANGELOG.md](CHANGELOG.md)                                                               | What changed, per release, with the run that proves it              |

## The API contract (OpenAPI 3.1)

**The client surface is versioned.** Every client route is served under `/api/v1`; the
pre-versioning `/api/*` paths answer a `308` to the same route under the version, and `/health`,
`/metrics` and `/api/docs` stay where the deployment polls them. What a version promises, what
counts as a breaking change, and how a version is deprecated and retired:
[docs/api/versioning.md](docs/api/versioning.md).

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

## Rate limits

Two edge buckets sit in front of the per-route throttler, and each request is counted in
exactly one of them:

| Bucket   | Who                                                                | Ceiling                                                                 | Code on 429           |
| -------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------- | --------------------- |
| `client` | A request carrying `Origin` or any `Sec-Fetch-*` header: a browser | `SECURITY_RATE_LIMIT_PER_MINUTE`, default **100** per client IP         | `RATE_LIMIT_EXCEEDED` |
| `server` | A request with neither: the web tier's own server-side fetch       | `SECURITY_SERVER_RATE_LIMIT_PER_MINUTE`, default **1000** per source IP | `SERVER_LIMIT`        |

The split exists because the web server calls the API from one address for the whole site.
Without it every visitor would share the web server's 100/minute and one busy page would
refuse the site. `RateLimit-Bucket` says which bucket answered; a refusal also carries
`RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset` and `Retry-After`.

The throttler adds the per-route limits on top: 60/minute by default, 10/minute on
`/auth/*` (`AUTH_RATE_LIMIT_PER_MINUTE`, unchanged by the split) and 5/minute on
`POST /contact`. Details, the failure modes and the tests: `docs/ops/rate-limit.md`.

## Rules this repo follows

## Rules the repository holds

- **PostgreSQL is the only read source for catalogue data.** No search service, no JSON file read at
  request time for facts; search is `pg_trgm` + `unaccent` in the database (decision D1).
- **Every value has a source.** A row without a citable source is refused; a fact the source does not
  carry stays `NULL` instead of being guessed (D2, `data/README.md`).
- **A record is `verified` only through `fn_approve_verified`**, with a reviewer, a date, a reason and
  a confidence of 90–100 (D3). `verification_audit` is append-only (D4).
- **Licences decide what may be published.** CC-BY-SA, non-commercial, no-derivative, view-only and
  unknown licences are refused everywhere, for images and for 3D (D5, D9,
  [ADR-0018](docs/adr/ADR-0018-cc-by-sa-refused.md)). Every asset file has a record, and the database
  refuses a displayed picture on a licence the platform cannot honour.
- **No paid service, no paid licence.** Free tiers and openly licensed assets only.
- **A number is MEASURED, or it is labelled EMULATED / PROPOSED / NOT MEASURED.** No invented figure,
  no invented data, no invented evidence.
- **The private phase is enforced, not remembered.** A public deploy cannot happen by forgetting a
  flag; the gate refuses it and names what is missing.

## Checks

Local, before pushing:

```bash
pnpm verify     # lint, format:check, typecheck, test, check:contrast, check:licenses, check:legal
```

That is the same set the hosted `Lint, format, types` job runs, plus the API and database suites,
which need a database:

```bash
set -a; . ./.env; set +a
pnpm test:db && pnpm --filter @gap/db test:mutations && pnpm db:rollback:test && pnpm db:seed
pnpm --filter @gap/api test
```

Hosted, on every pull request (`.github/workflows/ci.yml`, 8 jobs):

| Job                                                                                 | Required | Notes                                                                                                |
| ----------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------- |
| Lint, format, types                                                                 | yes      | the whole `quality` set, plus licence and legal gates                                                |
| Dataset invariants (schema, coverage, row counts, dedupe provenance)                | yes      | Python gates over `data/`                                                                            |
| API tests with coverage gate (80%)                                                  | yes      | needs PostgreSQL and Redis services                                                                  |
| Database (migrations, 87 constraint tests, rollback, seed) in postgres:16 container | yes      | the database steps in `.gate-config/merge-ready-criteria.yaml`; its name says 87, the suite runs 156 |
| docker compose (postgres 16 + redis healthy, connection test, migrations)           | yes      | proves the documented one-command database                                                           |
| Web build + Storybook build (against the real API)                                  | no       | informational; green on the base commit                                                              |
| axe WCAG 2.2 (app + Storybook) and Lighthouse CI (mobile, median of 3)              | no       | informational; green on the base commit                                                              |
| Admin console e2e (Playwright) with axe and screenshots                             | no       | informational; green on the base commit                                                              |

The required set is `.gate-config/merge-ready-criteria.yaml`. The job names in that file are the
check names GitHub reports, which is why the `Database` job still says "87 constraint tests" while
the suite itself runs 156: renaming a job changes the name of a required check, so the label moves
only together with that file. The same file still lists `Web build + Storybook`, `axe WCAG 2.2 and
Lighthouse CI` and `Admin console e2e` under `known_debt_jobs`, and says touching one of them in
another work package is a scope violation: that list records what the gate does, not whether a job is
green today.

The `Validate ingestion provenance` step in the `Database` job runs
`pnpm tsx scripts/ingestion/validate-all.ts --min-vpic 0` (schema-only on seed DB): the database that
job builds comes from the migrations and the seed and has never been through the ingestion, so the
vPIC volume floor is reported as not asserted there rather than failing on rows that were never run,
while every other provenance rule still applies. The full ingestion check uses the default
`--min-vpic 1000` after an ingestion run.

All eight jobs are green on the base commit `22e8f110` (CI run 49640596646). They were not always:
the Storybook `axe` step and `Admin console e2e` were red for weeks and went green with #204. A red
job is still not automatically your change: read the base run before you debug, and never disable a
step to make a pull request green.

## Owner decisions

The owner decides the stage, the merge, the spend and anything a document leaves open. An open
question is recorded as an open question, not answered by a guess. Where a document has to state a
fact only he can settle, it says so.
