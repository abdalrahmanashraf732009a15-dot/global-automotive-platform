-- Up Migration
-- ---------------------------------------------------------------------------
-- 0062 - moderation backend completion: pre-moderation/spam holds, user
-- penalties (warn / suspend / ban with expiry) and part-offer reports
-- (بلاغات عروض).
--
-- Community posts/comments gain a `held` status (status is varchar(15), so no
-- enum change): content the spam heuristics flag, or anything from a warned
-- user, lands in `held` instead of `published` and only a moderator moves it
-- on. The score/reasons that held it are stored beside the row so the queue
-- shows why. Offers are already reviewed before publishing, so a spam flag
-- there raises `stricter_review` (existing column) and records the same
-- score/reasons for the reviewer.
--
-- Penalties are their own rows, never a flag on users: warn pre-moderates,
-- suspend/ban block posting and offer creation until `expires_at` (a ban may
-- be permanent with NULL expiry; a suspension must expire). Revocation is a
-- timestamp + reason, so history survives.
--
-- Offer reports mirror community_reports (open -> resolved/dismissed, closed
-- exactly once) with a category, the resolver and an optional offer
-- suspension recorded in audit_logs by the API. One open report per reporter
-- per offer stops report spam at the schema.
-- ---------------------------------------------------------------------------

-- ---------- spam hold evidence on community content and offers ----------
ALTER TABLE community_posts
  ADD COLUMN spam_score smallint NOT NULL DEFAULT 0,
  ADD COLUMN spam_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN held_at timestamptz,
  ADD CONSTRAINT ck_community_posts_spam_score CHECK (spam_score BETWEEN 0 AND 100),
  ADD CONSTRAINT ck_community_posts_held CHECK (status <> 'held' OR held_at IS NOT NULL);
ALTER TABLE comments
  ADD COLUMN spam_score smallint NOT NULL DEFAULT 0,
  ADD COLUMN spam_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN held_at timestamptz,
  ADD CONSTRAINT ck_comments_spam_score CHECK (spam_score BETWEEN 0 AND 100),
  ADD CONSTRAINT ck_comments_held CHECK (status <> 'held' OR held_at IS NOT NULL);
ALTER TABLE part_offers
  ADD COLUMN spam_score smallint NOT NULL DEFAULT 0,
  ADD COLUMN spam_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD CONSTRAINT ck_part_offers_spam_score CHECK (spam_score BETWEEN 0 AND 100);
-- The held queue drains oldest first, like the reports queue.
CREATE INDEX ix_community_posts_held ON community_posts (created_at) WHERE status = 'held';
CREATE INDEX ix_comments_held ON comments (created_at) WHERE status = 'held';

-- ---------- penalties: warn / suspend / ban, expiry, revocation ----------
CREATE TABLE user_penalties (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  user_id uuid NOT NULL REFERENCES users(id) DEFERRABLE,
  level varchar(10) NOT NULL,
  reason varchar(500) NOT NULL,
  issued_by uuid NOT NULL REFERENCES users(id) DEFERRABLE,
  starts_at timestamptz NOT NULL DEFAULT (now()),
  -- NULL expiry = permanent, allowed for ban (and warn) only.
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid REFERENCES users(id) DEFERRABLE,
  revoke_reason varchar(500),
  created_at timestamptz NOT NULL DEFAULT (now()),
  updated_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT ck_user_penalties_level CHECK (level IN ('warn','suspend','ban')),
  CONSTRAINT ck_user_penalties_window CHECK (expires_at IS NULL OR expires_at > starts_at),
  CONSTRAINT ck_user_penalties_suspend_expires CHECK (level <> 'suspend' OR expires_at IS NOT NULL),
  CONSTRAINT ck_user_penalties_revoked CHECK (
    (revoked_at IS NULL AND revoked_by IS NULL)
    OR (revoked_at IS NOT NULL AND revoked_by IS NOT NULL)
  )
);
-- Enforcement lookup: a user's live penalties.
CREATE INDEX ix_user_penalties_live ON user_penalties (user_id, level, expires_at)
  WHERE revoked_at IS NULL;
CREATE INDEX ix_user_penalties_created ON user_penalties (created_at DESC);

-- ---------- part-offer reports (بلاغات عروض) ----------
CREATE TABLE part_offer_reports (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  offer_id uuid NOT NULL REFERENCES part_offers(id) DEFERRABLE,
  reporter_id uuid NOT NULL REFERENCES users(id) DEFERRABLE,
  category varchar(20) NOT NULL,
  reason varchar(500) NOT NULL,
  status varchar(15) NOT NULL DEFAULT 'open',
  resolved_by uuid REFERENCES users(id) DEFERRABLE,
  resolved_at timestamptz,
  resolution_reason varchar(500),
  created_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT ck_part_offer_reports_category CHECK (
    category IN ('scam','wrong_part','wrong_price','unavailable','abusive','other')
  ),
  CONSTRAINT ck_part_offer_reports_status CHECK (status IN ('open','resolved','dismissed')),
  CONSTRAINT ck_part_offer_reports_resolved CHECK (
    (status = 'open' AND resolved_by IS NULL AND resolved_at IS NULL)
    OR (status <> 'open' AND resolved_by IS NOT NULL AND resolved_at IS NOT NULL)
  )
);
-- One open report per reporter per offer; a closed one may be re-reported.
CREATE UNIQUE INDEX ux_part_offer_reports_open
  ON part_offer_reports (offer_id, reporter_id) WHERE status = 'open';
CREATE INDEX ix_part_offer_reports_queue ON part_offer_reports (status, created_at);
CREATE INDEX ix_part_offer_reports_offer ON part_offer_reports (offer_id, status);

COMMENT ON TABLE user_penalties IS
  'Moderation penalties: warn pre-moderates new content, suspend/ban block posting and offer creation until expires_at (ban may be permanent). Revoked rows stay as history.';
COMMENT ON TABLE part_offer_reports IS
  'Buyer reports against dealer part offers (بلاغات عروض): open -> resolved/dismissed exactly once, audited in audit_logs.';

-- Down Migration
-- Held content has no pre-0062 state: park it as hidden (never publish it by
-- rolling back) so a later re-up can re-add the held constraint.
UPDATE community_posts SET status = 'hidden' WHERE status = 'held';
UPDATE comments SET status = 'hidden' WHERE status = 'held';
DROP TABLE IF EXISTS part_offer_reports;
DROP TABLE IF EXISTS user_penalties;
DROP INDEX IF EXISTS ix_comments_held;
DROP INDEX IF EXISTS ix_community_posts_held;
ALTER TABLE part_offers
  DROP CONSTRAINT IF EXISTS ck_part_offers_spam_score,
  DROP COLUMN IF EXISTS spam_reasons,
  DROP COLUMN IF EXISTS spam_score;
ALTER TABLE comments
  DROP CONSTRAINT IF EXISTS ck_comments_held,
  DROP CONSTRAINT IF EXISTS ck_comments_spam_score,
  DROP COLUMN IF EXISTS held_at,
  DROP COLUMN IF EXISTS spam_reasons,
  DROP COLUMN IF EXISTS spam_score;
ALTER TABLE community_posts
  DROP CONSTRAINT IF EXISTS ck_community_posts_held,
  DROP CONSTRAINT IF EXISTS ck_community_posts_spam_score,
  DROP COLUMN IF EXISTS held_at,
  DROP COLUMN IF EXISTS spam_reasons,
  DROP COLUMN IF EXISTS spam_score;
