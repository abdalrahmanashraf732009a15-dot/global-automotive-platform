# Changelog

All changes for Stage 02. Status: NOT APPROVED.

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
- The database-types drift check in CI (`pnpm db:types` then `git diff --exit-code packages/db/src/generated/db-types.ts`, added in PR #16) has NOT been tested to fail. Nobody has edited the generated file by hand and watched CI go red, so there is no proof it catches a hand edit. It needs PostgreSQL to regenerate, which was not available locally. The only evidence that it ran at all is commit fc63dcb, which says it caught a raw/prettier mismatch. UNVERIFIED.

### Not in this stage

Marketplace, community, payments, parts catalogue. Screens 07 to 12 are direction only.
