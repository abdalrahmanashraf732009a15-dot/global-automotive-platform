-- Up Migration
-- Stage 02 addition (decision recorded in docs/DECISIONS-STAGE-02.md, D-02-03):
-- v1.3.1 has users, roles and user_roles but no place to store refresh sessions.
-- The refresh token itself is never stored, only its SHA-256 hash.

CREATE TABLE auth_sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  family_id    uuid NOT NULL,
  token_hash   char(64) NOT NULL UNIQUE,
  expires_at   timestamptz NOT NULL,
  revoked_at   timestamptz,
  replaced_by  uuid REFERENCES auth_sessions(id),
  user_agent   varchar(300),
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_session_hash_hex CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT ck_session_expiry CHECK (expires_at > created_at)
);
CREATE INDEX ix_auth_sessions_user ON auth_sessions (user_id);
CREATE INDEX ix_auth_sessions_family ON auth_sessions (family_id);

INSERT INTO roles (code, name) VALUES
  ('user', 'User'),
  ('moderator', 'Moderator'),
  ('admin', 'Administrator');

-- Down Migration
DROP TABLE IF EXISTS auth_sessions CASCADE;
DELETE FROM roles WHERE code IN ('user', 'moderator', 'admin');
