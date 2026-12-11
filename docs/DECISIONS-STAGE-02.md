# Decisions and assumptions, Stage 02

> **خلاصة عربية:** قرارات وافتراضات المرحلة 02 بأرقام ثابتة: لون الزر الأساسي، ومصدر المخطط، وجدول auth_sessions، وأداة الترحيل، ومستوى المحتوى في البيانات التجريبية.

Status: NOT APPROVED. The owner approves or changes each of these. IDs are stable.

## Changed Stage 01 decisions (one paragraph each)

**D-02-01 Primary button colour.** Stage 01 palette lists electric blue `#2F6BFF` for actions. White text on it measured 4.49:1 with axe-core, under the 4.5:1 AA minimum, and axe failed the build check on the home page. Buttons now use `#1F57E0` (Stage 01 "blue-hover"), hover `#0F2A6B`. Every other colour is unchanged. Verify: `pnpm --filter @gap/web test:a11y` with the app running.

**D-02-02 Schema source of truth.** The order's appendix sketches a small Prisma model (Vehicle, Media, License, content level "L3" for the seed). The real Stage 01 file `DATABASE_SCHEMA_postgres_v1.3.1.sql` is a 64-table schema with `vehicle_configurations`, content levels 1 to 5, `asset_licenses` and the `license_is_approved()` function. I used the real schema, byte for byte, as migration 0001, and did not build the sketch. Reason: Stage 01 is approved and the sketch is a simplification of it.

## Decisions

**D-02-03 `auth_sessions` table (migration 0002).** v1.3.1 has users, roles and user_roles but nowhere to keep refresh sessions. Added `auth_sessions` (user, family id, SHA-256 hash of the token, expiry, revoked time, replaced-by) and seeded roles `user`, `moderator`, `admin`. The token itself is never stored. This is the only schema addition. Rollback removes it.

**D-02-04 Migration tool: node-pg-migrate with raw SQL, not Prisma or Drizzle.** The v1.3.1 schema relies on triggers, check constraints, partial indexes, enum types and guard functions (for example the content-level guard and the licence revocation guard). Prisma and Drizzle generate their own SQL from a model and cannot own those objects, so we would keep the real schema in raw SQL anyway and have two sources of truth. node-pg-migrate runs the approved SQL as written and supports Up and Down blocks. Cost: no generated TypeScript types for the database; the API uses typed raw queries (`pg`). PROPOSED for Stage 03: generate types from the live database (kysely-codegen or similar).

**D-02-05 Seed is content level 1, not "L3".** Level 2 needs a published licensed image, level 3 a licensed 3D model. No licensed media exists yet, so the 5 seeded vehicles are level 1, status verified. The database triggers would reject a higher level, and the API also caps the shown level by the evidence it finds.

**D-02-06 Seed values.** Only numbers printed in the cited manufacturer document are stored. A value that is not printed stays NULL (the page shows "Not published by the manufacturer"). Conversions are flagged in `audit_logs`. Each car has its source URL and retrieval date (2026-12-03).

## Assumptions (unclear points where I decided and continued)

- NestJS is pinned to v11 (v12 exists but its ecosystem packages were not all aligned when checked).
- No global `/api` prefix, so the refresh cookie path is `/auth` and ordinary calls never carry it.
- Rate limiting uses an in-memory store; Redis is in `docker-compose.yml` but not wired. PROPOSED for Stage 03 before more than one API instance runs. Behind a proxy set `TRUST_PROXY_HOPS`, or every client shares one limit.
- No register endpoint. Users are created by `pnpm --filter @gap/api create-user`. Registration belongs with the community stage.
- `GET /vehicles/:id` takes a `vehicle_configuration` id, because that is the unit that has specs and a content level.
- `GET /users/me` is an extra endpoint, added so the auth tests have a protected route.
- Media for a vehicle is filtered by licence. An unlicensed image is omitted (empty list), never a 403.
- Arabic is the default locale.
- Fonts: RESOLVED in the Stage 02.1 fix round. Cairo 3.130 (AR), Inter 4.001 (EN UI) and Space Grotesk 2.000 (EN display) are self-hosted WOFF2 with OFL-1.1 licence records in `docs/licenses/3d-models.json`, loaded with font-display: swap. Barlow Condensed was dropped (looked dated next to Space Grotesk in the render test; evidence `docs/evidence/fonts/`).
- Branch work goes through pull requests; nothing is merged to `main` after the first push, because acceptance is the owner's.
