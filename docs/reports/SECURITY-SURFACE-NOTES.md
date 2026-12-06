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

## Not covered here (NOT RUN, phase 10 still open)

- `auth.service.ts` beyond its transaction boundaries: refresh-token rotation, reuse detection, logout invalidation.
- The admin controllers' authorisation per route (a `RolesGuard` at the class level does not prove every route has it).
- File upload handling in `media` (type sniffing, size limits, path traversal on stored names).
- Secrets in the repo and in git history beyond the two clean scans already recorded on Dec 4–5.
- Dependency audit: `pnpm audit --prod` runs non-blocking in CI (`continue-on-error: true`), so a real advisory never
  fails a build.
