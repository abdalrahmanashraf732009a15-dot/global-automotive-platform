# Baseline audit — GLOBAL AUTOMOTIVE PLATFORM at main `8e9e408`

**خلاصة بالعربية:** هذا الملف يسجّل حالة المشروع عند `8e9e408` كما قيست فعلًا في هذه المراجعة، لا كما هو مكتوب في أي تقرير سابق. كل رقم فيه مأخوذ من أمر شُغّل أو من رد واجهة GitHub، وكل ما لم يُقس يسجَّل على أنه غير متحقق. المهمة توثيقية فقط: لا كود، ولا قاعدة بيانات، ولا migrations، ولا تغيير في CI أو شروط الاختبار.

- **Baseline head:** `8e9e408f36b44fb85272e7cbce841f0ea1c48034` (verified with `git rev-parse origin/main` and `gh` against the repository, 2026-12-06 13:06 EET)
- **Branch of this audit:** `docs/management-baseline-audit`, cut from that head. Nothing on `main` was touched.
- **Owner work order:** WhatsApp message `wamid.HBgMMjAxMTE3OTY4NzY1FQIAEhggQUM1NUMyNEVEQzYxMjEwRDMyMDg0RTZDNzJBNDA4QTMA`, 2026-12-06 13:03 EET.
- **Documents produced:** `BASELINE_AUDIT.md` (this file), `PR_BACKLOG_REGISTER.md`, `IMPLEMENTATION_STATUS.md`, `TECHNICAL_RISKS.md`.

## 0. Method and evidence

Three kinds of evidence appear in this document, and they are labelled differently because they mean different things:

| Label                    | Meaning                                                                                               |
| ------------------------ | ----------------------------------------------------------------------------------------------------- |
| **CI (run 47629088136)** | A GitHub Actions job that ran on this exact head and whose conclusion I read back from the API.       |
| **RAN HERE**             | A command I executed in this audit session, with its real output quoted.                              |
| **READ**                 | A file I opened at this head. It proves the file exists and what it says, not that the feature works. |
| **UNVERIFIED**           | No evidence obtained in this audit. Written as unverified rather than guessed.                        |

### CI on the baseline head

`gh run list --branch main` shows run **47629088136** on `8e9e408`, conclusion `success`. Its eight jobs, read from the API:

| Job                                                                                 | Conclusion | Started (UTC) |
| ----------------------------------------------------------------------------------- | ---------- | ------------- |
| Lint, format, types                                                                 | success    | 08:42:40      |
| Dataset invariants (schema, coverage, row counts, dedupe provenance)                | success    | 08:41:28      |
| Database (migrations, 76 constraint tests, rollback, seed) in postgres:16 container | success    | 08:41:53      |
| API tests with coverage gate (80%)                                                  | success    | 08:41:00      |
| Web build + Storybook build (against the real API)                                  | success    | 08:41:53      |
| axe WCAG 2.2 (app + Storybook) and Lighthouse CI (mobile, median of 3)              | success    | 08:42:34      |
| Admin console e2e (Playwright) with axe and screenshots                             | success    | 08:42:34      |
| docker compose (postgres 16 + redis healthy, connection test, migrations)           | success    | 08:41:20      |

Earlier runs on `main` for the record: `47563431081` success on `996f78a`; `47625412386` cancelled on `cb0e6f6`; `47625415961` cancelled on `b0d5c29`; `47625917276` cancelled on `03365f0`; `47626131487` **failure** on `ba512ff` (the pre-merge head of #61). The cancellations are concurrency supersedes, not test failures. The failure on `ba512ff` is not the state of `main`: `main` is `8e9e408` and its run is green.

### What I ran in this session

| Command                                      | Result (real output)                                                                                                         |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`                             | `packages/db typecheck: Done`, `packages/ui typecheck: Done`, `apps/web typecheck: Done`, `apps/api typecheck: Done`, exit 0 |
| `pnpm check:licenses`                        | `scanned 28 asset files; 33 paths in the licence table` / `LICENSE CHECK: PASS - every asset file is in the licence table`   |
| `pnpm check:bidi`                            | `bidi self-test: ok (12 cases)` / `bidi check: ok (2 message files, no unisolated Latin tokens)`                             |
| `pnpm test:phase`                            | node:test run completed, `# cancelled 0`, `# skipped 0`, `# todo 0`, duration 660 ms                                         |
| `pnpm test:i18n`                             | node:test run completed, `# cancelled 0`, `# skipped 0`, `# todo 0`, duration 116 ms                                         |
| `python3 tools/dataset/rowcounts.py --check` | `parsed=142 named=133 spec_blocks=85 pre_d3=93 final=76`                                                                     |

### What I did **not** run, and why

- **API jest suite** (`pnpm --filter @gap/api test`): it starts with `apps/api/test/global-setup.ts`, which needs Postgres on `127.0.0.1:5432`. My run failed before any test executed: `Error: connect ECONNREFUSED 127.0.0.1:5432`. I did not start a database for it, because the work order forbids touching the database. The suite is green on this head in CI (job "API tests with coverage gate (80%)"), and that is the evidence used in `IMPLEMENTATION_STATUS.md`; it is **not** evidence that I ran it here.
- **Database constraint tests, rollback, seed, backup/restore:** same reason. Green in CI on this head; not run here.
- **Playwright e2e, axe, Lighthouse:** need a built app and browsers. Green in CI on this head; not run here.
- **Web build:** not run here. Green in CI on this head.

## 1. Project structure (order item A) — READ

pnpm workspace monorepo. Top level at `8e9e408`:

- `apps/web` — Next.js application (11 route files under `src/app`)
- `apps/api` — NestJS application (13 test spec files)
- `packages/config`, `packages/db`, `packages/ui` — shared configuration, database layer and design system
- `tools/` — `3d`, `ci`, `dataset`, `doctor.mjs`, `i18n`, `licenses`, `real-device`
- `data/` — the vehicle dataset (37 JSON files; 29 model files under `data/vehicles`, chery chevrolet lexus mg mitsubishi nissan toyota)
- `docs/` — stage reports, evidence trees, ADRs, ERD, measurements, security, ops
- `docker-compose.yml` — Postgres 16 + Redis for local runs
- `.github/workflows/ci.yml` — the only workflow; eight jobs

## 2. Applications (order item B)

**`apps/web`** — Next.js 15.5.29, App Router, `next-intl` with two locales (`ar.json`, `en.json`). 11 pages:

- `[locale]/admin/moderation/page.tsx`
- `[locale]/admin/page.tsx`
- `[locale]/admin/parts/page.tsx`
- `[locale]/admin/users/page.tsx`
- `[locale]/cars/[id]/page.tsx`
- `[locale]/cars/page.tsx`
- `[locale]/login/page.tsx`
- `[locale]/page.tsx`
- `[locale]/studio/compare/page.tsx`
- `[locale]/studio/measure/page.tsx`
- `[locale]/studio/page.tsx`

10 components in `src/components` (including `StudioViewer.tsx`, `MeasureRunner.tsx`, `CarsBrowser.tsx`, `BuildCompare.tsx`, `MobileMenu.tsx`). A service worker (`public/sw-measure.js`) is registered on the measure page only.

**`apps/api`** — NestJS, modules under `src/`: `admin`, `auth`, `builds`, `common`, `community`, `config`, `db`, `health`, `licenses`, `marketplace`, `media`, `parts`, `studio`, `users`, `vehicles`. Endpoint surface, counted from the controllers (READ):

| Module                                                | Endpoints                                                                                                                                                                                     | Note                                                          |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `vehicles`                                            | `GET /vehicles`, `GET /vehicles/:id`                                                                                                                                                          |                                                               |
| `builds`                                              | `GET /builds/:id/compare/:otherId`                                                                                                                                                            |                                                               |
| `studio`                                              | `GET /studio/models/:modelId/camera-presets`                                                                                                                                                  |                                                               |
| `admin`                                               | `GET /admin/users`, `GET /admin/users/:id`, `PATCH /admin/users/:id/roles`, `POST /admin/users/:id/sessions/revoke`, `GET /admin/moderation/items`, `PATCH /admin/moderation/items/:type/:id` |                                                               |
| `users`                                               | `GET /users/me`                                                                                                                                                                               |                                                               |
| `auth`, `health`, `media`, `licenses`, `config`, `db` | auth/session, health, media upload + licence, licence checking, configuration, database access                                                                                                |                                                               |
| `marketplace`, `parts`, `community`                   | **none**                                                                                                                                                                                      | module shells with no controllers or providers, see section 8 |

## 3. Database and migrations (order item C) — READ

Five migrations, applied in this order:

- `0001_baseline_v1.3.1.sql`
- `0002_auth_sessions_and_roles.sql`
- `0003_spec_block_uniqueness.sql`
- `0004_s04_enforcement.sql`
- `0005_s04_fitment_consistency.sql`

`grep -hoiE '^create table' packages/db/migrations/*.sql | wc -l` → **64 tables**. Generated TypeScript types live in `packages/db/src/generated/db-types.ts` and CI fails if they drift from the migrations (`git diff --exit-code` after `pnpm db:types`).

Seed: `packages/db/seed/vehicles.json` holds **5 vehicles** (`gr86`, `civic-type-r`, `mx5`, `mustang-gt`, `crv`). Constraint tests: the CI job name states **76 constraint tests**; the file is `packages/db/tests/constraint_tests.sql`. The live row counts inside a running database were **not** measured in this audit (no database started): UNVERIFIED.

## 4. Cars, specifications and data sources (order item D)

- `data/` holds 37 JSON files: `data/vehicles/` (29 model files across chery chevrolet lexus mg mitsubishi nissan toyota), `data/export/` (dataset.json, dataset-variants.csv, dataset-fields.csv, dataset.xlsx, coverage.json), `data/schema/fields.json`, plus provenance documents (`MODEL-YEAR-SOURCES.json`, `PUBLISHER-OPERATOR.json`, `COVERAGE.md`, `NEEDS-SECOND-SOURCE.md`, `DEDUPE-LOG.md`, `PRICES.md`).
- Row counts measured here: `parsed=142 named=133 spec_blocks=85 pre_d3=93 final=76`.
- The API serves vehicles from the database (`vehicles.service.ts`), not from `data/`; the dataset pipeline and the seeded catalogue are separate paths. The seeded catalogue is 5 vehicles; the dataset's final row count is 76. **How those two relate at runtime is UNVERIFIED in this audit** — it needs a running database and a query, which the work order's database rule rules out for this task.
- Sources: every dataset value carries a source URL in the model files (READ), and CI enforces it (`python3 tools/dataset/invariants.py`). Single-source rows are listed in `data/NEEDS-SECOND-SOURCE.md` (READ: the file exists and lists them; I did not count them here).

## 5. Users, roles and administration (order item E)

Tables (READ): `users`, `user_profiles`, `roles`, `user_roles`, `auth_sessions`, `oauth_accounts`, `notifications`, `favorites`, `follows`, `likes`, `comments`, `audit_logs`. Admin API: 6 endpoints (table above). Admin UI: `admin/page.tsx`, `admin/users/page.tsx`, `admin/moderation/page.tsx`, `admin/parts/page.tsx`. The parts admin page is a placeholder (section 8).

Role and status labels, the moderation queue and session revocation are implemented in the API and covered by `apps/api/test/admin.spec.ts` and `apps/api/test/auth.spec.ts` (READ: the files exist; CI runs them green; not run by me here).

## 6. Studio and 3D (order item F)

- Pages: `studio/page.tsx` (viewer), `studio/compare/page.tsx`, `studio/measure/page.tsx` (the owner's measurement tool).
- Components: `StudioViewer.tsx`, `StudioLaunch.tsx`, `StudioPresets.tsx`, `PresetButtons.tsx`, `MeasureRunner.tsx`.
- Assets: `apps/web/public/models/` — `coupe.high/medium/low.glb`, `suv.high/medium/low.glb`, `wheel-aero.glb`, `wheel-spoke.glb`, posters, `asset_manifest.json`; HDRI in `apps/web/public/hdri/`.
- Pipeline: `tools/3d/` — build-lods.mjs build-test-vehicles.mjs build-wheels.mjs extract-suv.mjs extract-textures.mjs verify-lods.mjsand `verify-lods.mjs`, which CI runs as a gate ("LOD budgets").
- Known defects on this head are recorded in `docs/stage-04/DEFECTS.md` (UI-02, UI-03, UI-04 open; UI-01, UI-07 fixed; UI-05, UI-06, UI-08 open). They are not re-measured here.

## 7. Builds and customization (order item G)

Tables: `build_configurations`, `build_selections`, `saved_builds`, `customization_categories`, `customization_options`, `vehicle_customization_slots`, `vehicle_slot_options`, `vehicle_configurations`. API: one endpoint, `GET /builds/:id/compare/:otherId`. UI: `BuildCompare.tsx` and the compare page. Creating and saving a build through the API is **not** exposed by any controller on this head (READ: no `POST` route in `builds.controller.ts`) — the tables exist, the write path does not. Classification in `IMPLEMENTATION_STATUS.md`.

## 8. Parts and Marketplace (order item H)

The three module files say it themselves, verbatim from `apps/api/src/marketplace/marketplace.module.ts`, `parts/parts.module.ts` and `community/community.module.ts`:

> `/** Empty module shell. Intentionally has no controllers or providers in Stage 02. */`

The database, in contrast, has `sellers`, `listings`, `products`, `product_brands`, `product_categories`, `product_images`, `product_reviews`, `product_specifications`, `compatibility_records`, `carts`, `cart_items`, `orders`, `order_items`, `payments` — 14 tables, each created once in the baseline migration. There is no inventory table, no price table and no shipment table (`grep -ci inventory|shipment` over the migrations returns 0 for both). The admin parts page renders a placeholder message. The full table-by-table review the work order asked for is in `IMPLEMENTATION_STATUS.md`, section 4.

## 9. Licensing and assets (order item I)

`asset_licenses` and `assets_3d` tables; `LicensesService` re-checks approval in code (verified/commercial use/verified_by/verified_at/evidence file) rather than trusting a status column; `tools/licenses/check-licenses.mjs` is a CI gate and passed here: `scanned 28 asset files; 33 paths in the licence table`. Attribution surfaces: `studio#credits`, `docs/licenses/`.

## 10. Tests and CI (order item J) — READ + RAN HERE

One workflow, `.github/workflows/ci.yml`, eight jobs: `quality`, `dataset`, `database`, `api`, `web-build`, `a11y-lighthouse`, `admin-e2e`, `compose`. Test inventory: 13 API spec files, 6 Playwright specs (`admin`, `lod-policy`, `public`, `studio`, `studio-fallback`, `studio-launch-gate`), the SQL constraint suite, the dataset Python gates, and the node:test files for the phase gate and the i18n messages. Coverage gate: 80% on the API job.

Locally verified in this session: typecheck, licence check, bidi check, phase tests, i18n tests, dataset row counts (table in section 0). Not verified locally: everything that needs a database, a built app or a browser.

## 11. Open issues (order item K) — READ from the API

`gh issue list --state open` returns **8** issues, all from the original planning set: `#1 D01 Master Project Document`, `#2 D02 Complete Sitemap`, `#3 D04 Visual Identity Moodboard`, `#4 D03 System Architecture`, `#5 D05 Database ERD`, `#6 D06 Initial Vehicle Data Structure`, `#7 D07 Technical Decisions Document`, `#8 D08 Completion report and quality review`. Whether each of those deliverables exists in the repository is a separate question from whether the issue is open; they were not reconciled one by one in this audit — **UNVERIFIED**.

## 12. Open pull requests (order item L)

`gh pr list --state open` returns **14** open PRs at the time of this audit. Every field the work order asked for is in `PR_BACKLOG_REGISTER.md`, counted off the API, not from memory. No PR was closed, merged or edited.

## 13. What this audit does not establish

- The live contents of the database (tables, row counts, seeded catalogue) — no database was started.
- That any UI flow works end to end — no browser was driven for this task.
- That the open PRs merge cleanly after a rebase — only their current mergeable state was read.
- Whether the eight open issues still correspond to missing work.
- Anything about the A15 real-device performance row: `docs/REAL_DEVICE_SHEET.md` was read, not re-measured.
