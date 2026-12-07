# Phase 4 — backend and API audit (vehicles, auth, guards)

Baseline: `main` = `8525b8b`. Read: `apps/api/src/vehicles/*` (all four files), `apps/api/src/auth/auth.service.ts`,
`auth/jwt-auth.guard.ts`, `common/roles.guard.ts`, `common/throttle.guard.ts`, `common/error.filter.ts`,
`config/env.ts`, `app.setup.ts`. Nothing executed; the API suite is proven by CI (`api` job, green on `8525b8b` in run
`47705093657`). Admin, media, marketplace and community controllers were **not** read: phase 4 is done for the
catalogue and auth path, open for the rest.

## What is genuinely good here

- **Auth is careful.** argon2id at 19 MiB / 2 passes, a dummy hash verified when the email does not exist so response
  time does not reveal account existence, refresh tokens stored only as SHA-256 hashes, rotation inside a transaction
  with `SELECT … FOR UPDATE`, and a reused token revokes the whole family. That is a correct implementation of the
  standard pattern, not a sketch of one.
- **One error shape** (`{statusCode, code, message, requestId, timestamp}`) from a single `@Catch()` filter, with a
  generic 500 for anything unexpected and the stack only in the log. No internals leak to the client.
- **Every query is parameterised.** `list()` builds `$n` placeholders for `make`, `year`, `minLevel`, `take`, `skip`;
  the only interpolated strings are module-level constants (`BASE_FROM`, `EFFECTIVE_LEVEL_SQL`). No injection path.
- **The content-level rule is enforced twice** — a database trigger and `EFFECTIVE_LEVEL_SQL` — and the SQL takes the
  `LEAST` of stored and computed level, so a stale stored level cannot raise what the API shows. Defence in depth
  done the right way.
- Column types come from generated schema types, not hand-written interfaces, so a migration that renames a column
  breaks the build rather than the query.

## Findings

### B1 — the public catalogue never looks at `status`, so "draft" means nothing (severity: high)

`BASE_FROM` joins `trims`, `production_years`, `generations`, `vehicle_models`, `brands`, `markets` with no status
predicate anywhere, and `list()` adds only `make`, `year`, `minLevel`. `one()` reads a single configuration by id with
the same joins. Meanwhile the seed writes `vehicle_models.status = 'draft'` and `trims.status = 'draft'` for all five
cars. So every seeded car is served publicly while being flagged draft in the database, and there is no mechanism at
all to hold a model back from the catalogue.

This is the read-path half of the phase 2 finding: the seed marks rows draft, the API ignores the mark. Whichever way
it is fixed, the fix is a decision (should `/vehicles` list drafts at all? should it list them only for admins?), and
it is the same owner decision as "which vehicle universe is the product".

### B2 — `RolesGuard` fails open when `@Roles` is missing (severity: medium)

`if (!required || required.length === 0) return true;`. Standard NestJS behaviour, and fine when every protected
route declares its roles. The risk is the failure mode: a route that gets `@UseGuards(JwtAuthGuard, RolesGuard)` but
whose `@Roles(...)` is forgotten is authenticated-but-any-role, and nothing fails, warns, or tests for it. The
cheap guard against that is a test that walks the admin and media controllers' metadata and asserts every
non-public handler carries a non-empty roles list. That test does not exist.

### B3 — role changes take up to 15 minutes to apply (severity: low, by design, undocumented)

Roles are baked into the access token at sign time (`accessFor` signs `{sub, roles}`) with a 15-minute TTL
(`accessTtlSeconds: 15 * 60`), and `RolesGuard` reads them from the claims. Demoting or banning an admin therefore
leaves them with admin powers for up to 15 minutes. That is a normal trade and probably the right one; it should be
written down, because "we revoked the role" and "the role stopped working" are 15 minutes apart.

### B4 — every list request runs a full `count(*)` over the join (severity: low now, medium at catalogue size)

`list()` runs the count query and the page query on every call, both over the six-table join, with the
`EFFECTIVE_LEVEL_SQL` subqueries inside the projection. At 5 rows this is free. At the catalogue size the project is
aiming for (hundreds of configurations, then thousands), the count is a full scan per page view, and `EFFECTIVE_LEVEL_SQL`
runs two `NOT EXISTS` subqueries per row. Fix shape: compute `total` only when `skip === 0` or when a `count=true`
flag is set, and consider a materialised `effective_level` column refreshed by the same trigger that already computes
the rule.

### B5 — `skip` has no upper bound (severity: low)

`take` is capped at 100; `skip` is only `@Min(0)`. A client can request `skip=100000000` and make PostgreSQL walk the
whole result set to return an empty page. One `@Max(...)` closes it.

### B6 — `refresh()` commits and then throws, relying on a swallowed rollback (severity: low, hygiene)

On a reused token the code runs `UPDATE … revoked_at = now()` for the family, `COMMIT`s, then throws
`REFRESH_TOKEN_REUSED`; the `catch` then calls `ROLLBACK` on a finished transaction and swallows the error. It works,
and the intent is right, but the control flow means the revocation and the exception are coupled through a catch block
that must not fail. A `return` of a discriminated result, thrown after the `finally`, would read the same and be one
failure mode smaller.

### B7 — `pnpm audit --prod` is disabled in CI, so nothing watches dependencies (severity: medium, cross-reference)

See `CI-RELIABILITY-AUDIT.md` C4. The API's dependency surface is the part of this repo where an advisory matters
most, and the only check on it cannot fail.

## Not covered (phase 4 still open)

- `apps/api/src/admin/**` — per-route authorisation, and whether every mutating route logs an `audit_logs` row.
- `apps/api/src/media/**` — upload validation, MIME sniffing, size limits, stored-name handling.
- `apps/api/src/marketplace/**`, `community/**`, `parts/**` — read for nothing yet; these are the surfaces with the
  most user-supplied input.
- The API test suite's coverage gate is 80 % by line; nothing here says which _branches_ of the auth path are covered.
