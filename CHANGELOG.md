# Changelog

All changes for Stage 02. Status: NOT APPROVED.

## Unreleased

### Changed

- The API's client surface moved under `/api/v1` (order 066, WP63). The pre-versioning `/api/*`
  paths answer a `308` to the versioned route, keeping the query string and the method;
  `/health`, `/metrics` and `/api/docs` are unchanged. What a version promises and how one is
  deprecated and retired: `docs/api/versioning.md`. The web tier follows the version through
  `apps/web/src/lib/api-base.ts`.
- `API_VERSION` and `apps/api/package.json` are **1.0.0**: the URL's major is the contract's
  major, so a client reading `info.version` and a client reading the path agree.

## 0.2.0 (unreleased, 2026-12-03)

### Added

- pnpm monorepo, TypeScript, ESLint, Prettier, commit lint and hooks, docker-compose (untested), `.env.example` (A).
- GitHub Actions workflow: lint, format, types; database tests; API tests with 80% gate (A, PR #9).
- Stage 01 schema v1.3.1 as migration 0001 with Up and Down; migration 0002 `auth_sessions` and roles; 51 constraint tests; rollback test; seed of 5 vehicles with manufacturer source links (B).
- NestJS API: health, vehicles list and detail, login, refresh rotation, logout, `/users/me`, rate limit, helmet, CORS, OpenAPI file (C).
- Next.js 15 web app with Arabic (default, RTL) and English; Home, Cars, Car detail; SEO metadata; `@gap/ui` with 8 components and Storybook (D).
- `/studio` 3D page with two CC-BY test models, 3 LODs each, licence records (E).

### Changed

- Primary button colour `#2F6BFF` to `#1F57E0` for 4.5:1 contrast (D-02-01).

### Known risks

- Lighthouse CI on `/ar` (mobile, median of 3) is flaky. Performance failed once on PR #15 and passed on rerun, on the same web code: run 47187301252 (head 1bf4cb46d3a0cf317f718159bcd81c087b78ca53) failed with `/ar` performance median 0.890 (runs 0.89, 0.81, 0.97) against a 0.9 threshold. The rerun on the next head passed. Cause not yet found. To be investigated after the merge chain (UNVERIFIED: runner variance is the commit message's explanation, not shown by the logs).
- The database-types drift check in CI (`pnpm db:types` then `git diff --exit-code packages/db/src/generated/db-types.ts`, added in PR #16) is PROVEN to fail on a hand edit. Experiment: draft PR #23 hand-edited `AccountStatus` in `packages/db/src/generated/db-types.ts` (commit f9fcd8c665424800829b51d4705f86ba519d698a, no migration touched). Run 47334708675 failed at the step `Run git diff --exit-code packages/db/src/generated/db-types.ts`. PR #23 was closed without merging and its branch deleted.

### Not in this stage

Marketplace, community, payments, parts catalogue. Screens 07 to 12 are direction only.
