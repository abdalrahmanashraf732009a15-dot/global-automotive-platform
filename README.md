# VISION — Global Automotive Platform

**بالعربي:** منصة عربية/إنجليزية لتعديل السيارات، بكاتالوج سيارات ومحرر ثلاثي الأبعاد. كل قيمة في البيانات لها مصدر مكتوب. المشروع **ديمو خاص بميزانية صفر**: لا نشر، ولا شراء، ولا دمج على `main` بدون كلمة المالك.

A car-customisation platform in Arabic and English: a vehicle catalogue, a 3D studio, and a parts/marketplace direction that is not built yet. One monorepo, one database, no paid service.

## Status

- **Private demo.** Zero budget. No paid licence, subscription or service is used anywhere.
- **Nothing merges to `main` and nothing deploys without the owner's explicit word.** `main` sits at `5499487`; all work happens on branches and pull requests. Merging, tagging and publishing are the owner's decisions, not the agent's.
- **No picture is served in the catalogue.** Every card is a placeholder: 111 cards, 0 pictures (see [Pictures](#pictures-and-licences)).
- The site is not approved for public use: `GAP_PHASE` stays `private`, and the phase gate refuses a public build without the licensed-assets confirmation.

## Quick start

Needs Node 22, pnpm 10.9 (through corepack), and Docker for the database.

```bash
corepack enable
cp .env.example .env
# put a real secret in .env (the file ships with a placeholder):
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
pnpm install
docker compose up -d            # PostgreSQL 16 and Redis on their default ports
set -a; . ./.env; set +a
pnpm db:migrate:deploy          # 8 migrations, 0001 to 0008
pnpm db:seed                    # the 5 seed vehicles
pnpm --filter @gap/api dev      # http://localhost:4000, Swagger at /docs
pnpm --filter @gap/web dev      # http://localhost:3000/ar and /en
```

`pnpm doctor` checks the machine before you start. The 111 catalogue cars are **not** in the seed; they come from the importer:

```bash
DATABASE_URL=postgresql://... node packages/db/scripts/import-cars-pass.mjs
```

It reads `apps/web/src/data/cars-pass.json`, imports only the rows the file marks `catalogue_eligible`, reuses any brand, model, market or engine that already exists, never deletes, and is idempotent. `LICENCE_VERIFIER_EMAIL` must match an existing account or it approves no picture licence and says so.

## Where things are

| Path                               | What lives there                                                                                                                                                 |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/web`                         | Next.js 15 app: 24 locale routes (`ar` is the default, RTL) plus a catch-all 404, `messages/ar.json` and `messages/en.json`, the studio pages, the admin console |
| `apps/api`                         | NestJS 11 API: 9 controllers, 18 handlers, Argon2id auth with rotating refresh sessions, admin, media, studio camera presets, OpenAPI at `/docs`                 |
| `packages/db`                      | 8 migrations, 64 tables, the seed, the constraint suite (`tests/constraint_tests.sql`), rollback and backup tests, generated row types                           |
| `packages/ui`                      | Design tokens (`tokens.css` is the only source of colour) and the shared components with Storybook                                                               |
| `packages/config`                  | Shared TypeScript config                                                                                                                                         |
| `data/vehicles`                    | The dataset pipeline's source of truth: 35 model files across 10 makes, one file per model, every field with its source URL, date and quoted evidence            |
| `data/export`                      | The dataset exported whole (`dataset.json`) and per field/variant (CSV)                                                                                          |
| `apps/web/src/data/cars-pass.json` | The frozen catalogue snapshot the importer reads and four pages render from (see [Data flow](docs/architecture.md#data-flow))                                    |
| `docs`                             | Reports, audits, ADRs, evidence, licence records, ops runbooks                                                                                                   |
| `tools`                            | Licence check, bidi check, 3D LOD checks, the dataset gates, the doctor                                                                                          |
| `scripts`                          | Review-bundle builder, PGlite dev database, migration verifiers                                                                                                  |

## The seven gates

Run them from the repository root. `pnpm verify` is the one command to run before a push; the other six are the gates it does not cover.

| Gate     | Command               | What it refuses                                                                                                            | Needs                                                              |
| -------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| verify   | `pnpm verify`         | lint, format, type, API test, contrast or licence failure                                                                  | a reachable PostgreSQL 16 (the API tests build a scratch database) |
| licences | `pnpm check:licenses` | an image, font or 3D file with no licence record                                                                           | nothing                                                            |
| phase    | `pnpm check:phase`    | a public build without `GAP_LICENSED_ASSETS_CONFIRMED=true`, or a public phase on a localhost origin                       | nothing                                                            |
| bidi     | `pnpm check:bidi`     | a Latin token left unisolated inside an Arabic string                                                                      | nothing                                                            |
| contrast | `pnpm check:contrast` | a colour pair under the WCAG AA ratio                                                                                      | nothing                                                            |
| database | `pnpm test:db`        | a constraint that stops holding; it builds a scratch database from the migrations alone and expects exactly 87 result rows | a reachable PostgreSQL 16                                          |
| build    | `pnpm build`          | a TypeScript or Next build error in any package                                                                            | installed dependencies                                             |

CI runs these and more (dataset invariants, rollback, seed, backup/restore, generated-type drift, bundle budget, axe WCAG 2.2, Lighthouse mobile, Playwright on Chromium and WebKit) in 8 jobs; see `.github/workflows/ci.yml`.

## Current state, in numbers

Every number below was measured on this branch (`feat/vision-phase-a`, 126 commits ahead of `main`), not recalled. How each was measured is in the same row.

| Measure                                            | Value                                                                                   | Measured by                                                                                                          |
| -------------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Catalogue records in the frozen snapshot           | 152                                                                                     | counting `cars[]` in `apps/web/src/data/cars-pass.json`                                                              |
| Records the catalogue shows (`catalogue_eligible`) | 111                                                                                     | the same file's own flag; 41 are drafts                                                                              |
| Brands among those 111                             | 26 (28 across all 152)                                                                  | distinct `make`                                                                                                      |
| Records with a model year                          | 124 of 152, 90 of the 111                                                               | `year` not null                                                                                                      |
| Records with a price                               | 21 of the 111 (13 EGP, 7 EUR, 1 SAR)                                                    | `price` not null                                                                                                     |
| Snapshot size and hash                             | 1,013,003 bytes, `398e31d3b744eb91f857dc90534327b0e8319a575e125035ddc2ab2dc6acf4ed`     | `sha256sum`                                                                                                          |
| Pictures served in the catalogue                   | 0, with 111 placeholders                                                                | the serving rule in `apps/api/src/vehicles/vehicles.service.ts` and the counts in `docs/reports/VISION-REVIEW.md` §ح |
| Migrations                                         | 8 (`0001` to `0008`)                                                                    | `ls packages/db/migrations`                                                                                          |
| Tables created by the migrations                   | 64                                                                                      | `CREATE TABLE` across the migrations                                                                                 |
| API surface                                        | 9 controllers, 18 handlers                                                              | counting `@Controller` and route decorators                                                                          |
| Web routes                                         | 24 locale routes, plus a catch-all 404 and 5 proxy route handlers                       | `find apps/web/src/app -name page.tsx` / `route.ts`                                                                  |
| Constraint suite                                   | 87 expected result rows (86 `expect_*` calls plus one row a partial-index test inserts) | `EXPECTED` in `packages/db/src/test-constraints.ts`                                                                  |
| CI jobs                                            | 8                                                                                       | `.github/workflows/ci.yml`                                                                                           |

Where a report and the tree disagree, the tree wins. The disagreements found while writing these docs are listed in `docs/decisions.md` under "Open corrections".

## Blocked — needs the owner

1. **Merging anything.** Every phase branch is a pull request; none is merged.
2. **Deploying anything.** There is no deploy workflow. Publishing the GitHub Pages preview again needs the owner's explicit approval.
3. **Injecting the 111 records into a real database.** Done only in an isolated PGlite file so far; a shared or production database needs the owner's word on environment and timing.
4. **Migrations `0006` to `0009`.** `0006`, `0007` and `0008` are on this branch only and were verified against a scratch database. `0009` lives on another branch, so the next free number is a decision, not a guess.
5. **Pictures.** No picture may be served until its licence source, commercial scope and a human review are on record. `check:licenses` passing does not mean approved.
6. **Two prices that did not store.** `bmw-3-series-320i-2025-eg` and `bmw-3-series-330i-2025-eg` carry an amount without a complete currency and price type; they entered without a price instead of failing the row.
7. **Public launch.** Needs licensed assets in place, a real domain, and the owner's decision; the phase gate enforces the flag, not the decision.

## Pictures and licences

A picture reaches a card only when its licence record is approved (`license_is_approved()`) **and** the picture is not a project-generated stand-in for a real manufacturer's model. The second rule is `servablePictureSql()` in `apps/api/src/vehicles/vehicles.service.ts`: generated pictures are served only for a fictional brand listed in `FICTIONAL_BRAND_IDS`, and that list is empty, so no generated picture is served at all. The 24 generated pictures stay as files and rows, withheld, for review.

Every image, font and 3D file needs a record in `docs/licenses/` before it is merged. `pnpm check:licenses` proves a record exists, never that the asset is cleared for production.

## Hard rules

- **Free tiers only.** No purchase, no subscription, no paid licence, no 3D model bought.
- **Nothing merges or deploys without the owner's explicit word.** Not a merge, not a tag, not a preview publish, not a shared-database migration.
- **No secret in any file.** `.env` is ignored; `.env.example` carries names and placeholders only.
- **A number is either measured or labelled.** MEASURED (with device, date, method) or marked EMULATED / PROPOSED / NOT MEASURED. Never a plausible number.
- **Every data value has a source.** A value that no cited manufacturer document prints stays empty (NULL). No estimates, no conversions that change meaning, no aggregator or dealer value mixed in with official ones.
- **Arabic is the default locale and every string is bilingual.** Brand names stay Latin inside Arabic text, wrapped so the direction cannot leak.
- **Do not claim something works unless you ran it.** Put the command and its output in the pull request.

See `CONTRIBUTING.md`, `SECURITY.md`, and for the day-to-day loops `docs/runbook.md`, `docs/architecture.md`, `docs/decisions.md`, `docs/onboarding.md`.
