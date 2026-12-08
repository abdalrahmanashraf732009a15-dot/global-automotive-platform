-- Up Migration
-- ---------------------------------------------------------------------------
-- 0018: a per-user session epoch, so a security event can end access tokens at once.
--
-- Owner decision (2026-12-08): an ordinary sign-out may leave an access token usable for up to
-- 15 minutes (the access token's own lifetime), but a password change, or a revocation done
-- for a security reason, must invalidate the affected sessions immediately.
--
-- Access tokens are signed and stateless, so their expiry cannot be shortened after the fact.
-- Each token carries the user's epoch ("ep") at the time it was issued. A security event adds
-- one to users.session_epoch in the same transaction that revokes the refresh sessions, and the
-- auth guard refuses any token whose epoch no longer matches. An ordinary logout does not touch
-- the epoch, which is what keeps the 15-minute window for ordinary sign-out and nothing else.
-- ---------------------------------------------------------------------------

ALTER TABLE "users" ADD COLUMN "session_epoch" integer NOT NULL DEFAULT 0;

COMMENT ON COLUMN "users"."session_epoch" IS 'Raised by every security-driven session revocation (password change, admin revoke, role change, refresh-token reuse). Access tokens carry the value they were issued under and are refused when it no longer matches.';

-- Down Migration
ALTER TABLE "users" DROP COLUMN IF EXISTS "session_epoch";
