-- Up Migration
-- Password reset (owner order, 2026-12-26): a reset link is single-use and expires.
-- The token itself is never stored, only its SHA-256 hash, the same rule auth_sessions
-- follows. used_at is set when the link is spent; a second presentation finds it non-null
-- and is refused. A new request retires the account's open links before inserting its own.
--
-- users.session_epoch is the revocation counter behind "the old sessions end at once":
-- a password change raises it in the same transaction, the access token carries the epoch
-- it was minted under, and the auth guard refuses a token whose epoch is older than the
-- account's. Without it a reset would leave every issued access token working until it
-- expired, which is not what the order asks for.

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
-- The one live link per account is looked up by user, and only rows still open matter.
CREATE INDEX ix_password_reset_open ON password_reset_tokens (user_id) WHERE used_at IS NULL;

ALTER TABLE users ADD COLUMN session_epoch integer NOT NULL DEFAULT 0;

COMMENT ON TABLE password_reset_tokens IS 'Single-use password reset links. token_hash is the SHA-256 of the token in the link; the token is never stored.';
COMMENT ON COLUMN users.session_epoch IS 'Revocation counter. A password change raises it; an access token minted under an older epoch is refused.';

-- Down Migration
ALTER TABLE users DROP COLUMN IF EXISTS session_epoch;
DROP TABLE IF EXISTS password_reset_tokens CASCADE;
