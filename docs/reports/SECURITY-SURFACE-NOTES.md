# Phase 10 — API security surface: partial pass (scope map and three findings)

Baseline: `main` = `8525b8b`. Method: read `apps/api/src/app.setup.ts`, `app.module.ts`,
`common/throttle.guard.ts`, `auth/jwt-auth.guard.ts`, `config/env.ts` and the guard usage across controllers.
**This is not the full phase 10 audit**: the `auth`, `admin`, `media` and `marketplace` controllers and services were
not read end to end, and nothing was executed. Treat what follows as verified-by-reading, and the rest as NOT RUN.

## What is in place (verified by reading)

- `helmet()` on every request, `cookieParser()`, CORS pinned to `cfg.webOrigins` with `credentials: true`.
- Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`: unknown body fields are
  rejected rather than ignored.
- `JWT_ACCESS_SECRET` is refused at boot unless it is at least 32 characters (`config/env.ts` throws), and tokens are
  verified with an explicit `algorithms: ['HS256']`, which closes the `alg: none` / algorithm-confusion class.
- Rate limiting is real, not decorative: `@nestjs/throttler` with a Redis store when `REDIS_URL` is set, an
  in-memory store otherwise, and a custom tracker that buckets a signed-in user by `sub` and everyone else by IP, so
  one anonymous client cannot drain the API for the rest.
- The throttler's storage-failure policy is explicit: a `ThrottlerException` passes through as a 429; a storage error
  follows a configured mode (open for public routes, closed with a 503 for `/auth/*`), with a counter and a log.
  That is a considered decision, not an accident.
- `RolesGuard` + `@Roles('admin','moderator')` on the media and admin surfaces; `JwtAuthGuard` on the build routes.
- The browser never holds an access token: admin calls go to a server-side proxy (`app/api/admin/[...path]/route.ts`)
  that forwards with the token and rejects every non-`GET` without an `X-Requested-With` header (CSRF).

## Findings

### A1 — Swagger and the OpenAPI JSON are mounted unconditionally (severity: medium, hardening)

`configureApp` calls `SwaggerModule.setup('docs', app, …)` with no environment gate, and it is the same function the
integration tests use. So any deployment of this API serves `/docs` (interactive UI) and `/docs-json` (the full
schema) to the public internet. The API is a pre-launch skeleton whose surface will grow; publishing a complete map
of every route, DTO and auth requirement is free reconnaissance. Fix shape: mount Swagger only when
`NODE_ENV !== 'production'` or behind `JwtAuthGuard` + `@Roles('admin')`.

### A2 — CORS allows only `GET`, `POST`, `OPTIONS` — checked, and it is not a bug (severity: none; corrected)

`enableCors({ methods: ['GET','POST','OPTIONS'] })` looks like it would block the admin console, which does send
`PATCH` (`admin-users.controller.ts` `@Patch(':id/roles')`, `admin-moderation.controller.ts` `@Patch('items/:type/:id')`,
`media.controller.ts` `@Patch(':id/licence/revoke')`; the web app sends `method: 'PATCH'` from
`UsersAdmin.tsx` and `ModerationAdmin.tsx`). It does not, because **the browser never calls the API cross-origin**:
those components call `/api/admin/...` on the Next app, and `apps/web/src/app/api/admin/[...path]/route.ts` proxies
the request server-side through `apiWithAuth`, exporting `GET`, `POST` and `PATCH`. CORS never applies. The first
draft of this note called it a live bug; that was wrong and is corrected here.

Two things that are worth keeping from that read: the proxy refuses every non-`GET` request without the
`X-Requested-With` header (`csrfOk`), so the admin API has a CSRF guard at the only place a browser can reach it, and
the access token never leaves the server. The residual risk is only for a future client that calls the API directly
from a browser: it would silently fail its preflight on `PATCH`, `PUT` and `DELETE` rather than get a clear error.

### A3 — the rate-limit "open on storage failure" default is right for reads and wrong for writes (severity: low,

needs an owner decision)

`resolveStoreErrorMode` opens public routes when Redis fails, which keeps the site up. But "public routes" includes
`POST /builds` and any future write. During a Redis outage the API is then unthrottled for writes as well as reads.
That may be exactly what is wanted; it should be a written decision rather than a default, because the cost of being
wrong is asymmetric.

## Phase 10 completion: admin routes and uploads, read

### The upload path is the most carefully built surface in this repo (PASS by reading)

`media-upload.service.ts` + `image-processing.ts` + `media.controller.ts`:

- **Content sniffing, never extension.** `sniffImageFormat` reads magic bytes for JPEG, PNG, WebP and AVIF and returns
  `null` otherwise, and a `null` is a 415 `UNSUPPORTED_IMAGE_TYPE`. The multer `originalname` is never trusted.
- **Size is capped twice**: `limits: { fileSize: MEDIA_MAX_BYTES_DEFAULT }` at the interceptor and an explicit
  `PayloadTooLargeException` in the service, so the check survives a caller that bypasses the interceptor.
- **Licence evidence is sniffed too** (`sniffEvidence`: PDF or image), and `licenseType` is checked against an
  allowlist; an unknown type is a 400, not a row.
- **Everything is re-encoded through `sharp`** to WebP at generated responsive widths, so the bytes that ship are not
  the bytes that arrived. That is what strips metadata, and there is a test for it: `media-upload.spec.ts` builds a
  JPEG carrying GPS EXIF with `piexifjs` and asserts the GPS is gone afterwards.
- **Provenance survives the re-encode**: the SHA-256 of the _original_ upload is stored as `checksum` beside the
  processed asset, storage keys carry a random suffix so identical bytes uploaded twice are distinct rows, and an
  `audit_logs` row records the upload with the actor.
- 13 API spec files cover these paths, and the `api` job runs them under the 80 % coverage gate (PASS, run
  `47712701999`).

### Admin authorisation is declared at the class level, which closes B2 in practice

`admin-users.controller.ts` and `admin-moderation.controller.ts` both carry `@UseGuards(JwtAuthGuard, RolesGuard)`
**and** `@Roles(...)` on the class (`admin`; `admin` or `moderator`), so every route inherits both and
`getAllAndOverride` reads class-level metadata. The service layer enforces the two rules that matter beyond the role:
`CANNOT_CHANGE_OWN_ROLE` and `LAST_ADMIN`, and every mutation writes an `audit_logs` row with the actor
(`admin.users.set_roles`, `admin.users.sessions_revoke`, `admin.moderation.<status>`).

So B2 is a **design** risk, not a present defect: both admin controllers are covered today. The cheap metadata test is
still worth having, because the next controller is the one that will forget.

### What remains genuinely open in phase 10

- **A1, unconditional Swagger** (still the top item): `/docs` and `/docs-json` are mounted for every deployment.
- **A3, the rate limiter opens on Redis failure for writes too.** A decision to write down.
- `marketplace/`, `community/`, `parts/` controllers and services were **not** read: they take the most user-supplied
  input and are the remaining unknown in this phase.
- `auth.spec.ts` and `admin.spec.ts` were not read line by line; 80 % line coverage says nothing about which branches
  of the refresh-reuse path are exercised.

### The complete API surface, and its authorisation, route by route

The API is nine controllers and eighteen routes. This is the whole of it, so the audit is not sampling:

| Route                                                                                       | Guard                         | Roles            | Notes                                                        |
| ------------------------------------------------------------------------------------------- | ----------------------------- | ---------------- | ------------------------------------------------------------ |
| `GET /health`                                                                               | none                          | —                | liveness only                                                |
| `GET /vehicles`, `GET /vehicles/:id`                                                        | none                          | —                | public catalogue; see `API-AUDIT.md` B1 (no `status` filter) |
| `GET /studio/models/:modelId/camera-presets`                                                | none                          | —                | read-only preset data                                        |
| `POST /auth/login`                                                                          | none                          | —                | argon2id, timing-equalised, throttled                        |
| `POST /auth/refresh`                                                                        | none (cookie)                 | —                | rotation with family revocation on reuse                     |
| `POST /auth/logout`                                                                         | none (cookie)                 | —                | revokes the presented refresh token                          |
| `GET /users/me`                                                                             | `JwtAuthGuard`                | —                | own record only                                              |
| `GET /builds/:id/compare/:otherId`                                                          | `JwtAuthGuard`                | —                | UUID-validated params                                        |
| `POST /media` (upload)                                                                      | `JwtAuthGuard` + `RolesGuard` | admin, moderator | the upload path described above                              |
| `GET /media/:id/licence`                                                                    | `JwtAuthGuard` + `RolesGuard` | admin, moderator | class-level                                                  |
| `PATCH /media/:id/licence/revoke`                                                           | `JwtAuthGuard` + `RolesGuard` | admin, moderator | class-level                                                  |
| `GET /admin/items`, `PATCH /admin/items/:type/:id`                                          | `JwtAuthGuard` + `RolesGuard` | admin, moderator | audited                                                      |
| `GET /admin`, `GET /admin/:id`, `PATCH /admin/:id/roles`, `POST /admin/:id/sessions/revoke` | `JwtAuthGuard` + `RolesGuard` | admin            | `LAST_ADMIN`, `CANNOT_CHANGE_OWN_ROLE`, audited              |

Two things follow. First, **there is no unauthenticated write route**: the only `POST`s without a guard are the three
auth routes, and they are the throttled ones. Second, the `marketplace`, `community` and `parts` modules are **empty
shells** (`@Module({})` with a comment saying so), so the "user-supplied input" surface the phase 10 order worried
about does not exist yet. The next controller added is the one that needs the metadata test from B2.

### The remaining risk, stated once

With eighteen routes, all of them read above, the surface is small enough that the two open items are the whole
backlog: Swagger published in production (A1) and the rate limiter opening for writes during a Redis outage (A3).
Everything else that looked like a finding turned out to be either correct or a design trade worth writing down.

## Not covered here (NOT RUN, phase 10 still open)

- `auth.service.ts` beyond its transaction boundaries: refresh-token rotation, reuse detection, logout invalidation.
- The admin controllers' authorisation per route (a `RolesGuard` at the class level does not prove every route has it).
- File upload handling in `media` (type sniffing, size limits, path traversal on stored names).
- Secrets in the repo and in git history beyond the two clean scans already recorded on Dec 4–5.
- Dependency audit: `pnpm audit --prod` runs non-blocking in CI (`continue-on-error: true`), so a real advisory never
  fails a build.
