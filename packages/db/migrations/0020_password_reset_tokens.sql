-- Up Migration
-- Password reset (owner decision, 2026-12-08): a reset link is single-use and expires.
-- The token itself is never stored, only its SHA-256 hash, the same rule auth_sessions follows.
-- used_at is set when the link is spent; a second presentation finds it non-null and is refused.

CREATE TABLE password_reset_tokens (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   char(64) NOT NULL UNIQUE,
  expires_at   timestamptz NOT NULL,
  used_at      timestamptz,
  requested_ip inet,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_password_reset_hash_hex CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT ck_password_reset_expiry CHECK (expires_at > created_at)
);
CREATE INDEX ix_password_reset_user ON password_reset_tokens (user_id);
-- The one live link per account is looked up by user, and only rows that are still open matter.
CREATE INDEX ix_password_reset_open ON password_reset_tokens (user_id) WHERE used_at IS NULL;

COMMENT ON TABLE password_reset_tokens IS 'Single-use password reset links. token_hash is the SHA-256 of the token in the link; the token is never stored.';

-- Down Migration
DROP TABLE IF EXISTS password_reset_tokens CASCADE;
