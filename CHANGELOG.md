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

### Not in this stage

Marketplace, community, payments, parts catalogue. Screens 07 to 12 are direction only.
