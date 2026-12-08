# Session revocation window (phase 1 decision 12)

Owner decision, 2026-12-08: ordinary revocation may take up to 15 minutes to reach an access
token already issued. A password change, or a revocation done for a security reason, must
invalidate the affected sessions immediately.

## How it works

- Access tokens live 15 minutes at most (`ACCESS_TTL_CEILING_SECONDS = 900`, enforced when the
  config is read, so a longer `JWT_ACCESS_TTL_SECONDS` is rejected at start). Refresh tokens are
  rotated and stored hashed in `auth_sessions`.
- **Ordinary revocation** (logout, a single refresh token revoked): the refresh family closes at
  once, so no new access token can be issued. An access token already out stays valid until it
  expires, at most 15 minutes.
- **Immediate revocation** bumps `users.session_epoch`. Every access token carries the epoch it
  was issued under (`ep`); `JwtAuthGuard` compares it with the database on each request and
  answers `401 SESSION_REVOKED` on a mismatch. The same check answers for a disabled user. It
  applies to:
  - a password change (`POST /auth/password`: all sessions are revoked, the caller gets a new one);
  - an admin revoking a user's sessions, and a role change;
  - reuse of an already-rotated refresh token (a sign the token was stolen).
- Cost: one indexed read per authenticated request.

## Tests

`apps/api/test/session-security.spec.ts`, plus the updated `admin.spec.ts` (a demoted admin's
token gets 401 at once). Run: `cd apps/api && pnpm exec jest --runInBand --coverage=false
test/session-security.spec.ts`.
