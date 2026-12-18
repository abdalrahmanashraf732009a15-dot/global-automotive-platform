-- Up Migration
-- ---------------------------------------------------------------------------
-- 0025 - push subscriptions and per-user notification preferences (M2 WP28).
--
-- Number: 0020, 0021, 0022, 0023 and 0024 are already held by branches that are
-- open and unmerged (feat/password-reset, owner-decisions-verification-brand-scope,
-- feat/m2-wp21-parts-centers twice, feat/m2-wp-manufacturers-provenance), so this
-- file takes 0025 rather than one of those. The register in
-- docs/migrations-numbering.md carries the row and the reason.
--
-- Two tables, both new and both empty when this applies:
--
--   push_tokens - one row per browser subscription that a signed-in user opted
--     into. A subscription is not the user and not the device: the same phone
--     can hold two browsers, the same browser can be used by two accounts, and
--     the push service hands out a new endpoint when a subscription is renewed.
--     So the endpoint is the row's natural key and the user is a column that can
--     change, which is what makes "the same endpoint registered again" an update
--     instead of a second row.
--
--     The two key columns are the browser's own key material from
--     PushSubscription.getKey(): `p256dh` is the subscription's public P-256
--     point and `auth` is the shared secret the payload is encrypted with. They
--     are stored because a push cannot be encrypted without them, and they are
--     never returned by the API - the response type in push.dto.ts has no field
--     for either one.
--
--     A subscription is never deleted by the platform: a push service answering
--     404 or 410 means the browser is gone, and that is a fact worth keeping.
--     `disabled_at` plus `disabled_reason` is how a row stops being used, and
--     the shape check below is what stops a disabled row from having no reason.
--
--   notification_preferences - one row per user, created when the user first
--     changes something. No row means the defaults, so a user who never opened
--     the screen is not a special case in the send path: it reads the same
--     defaults this table would have written.
--
--     `product_news` defaults to false while the three product categories
--     default to true. A notification about the user's own build or their own
--     comment is part of the feature they used; news about the platform is not,
--     and turning it on has to be their choice.
--
-- Security notices are not in this table on purpose. A password change or a
-- sign-in from a new place is not a preference, and a user who turned every
-- switch off still has to be told. push.service.ts names that category
-- ('account') and skips the preference read for it.
--
-- Measured before writing this file, on the schema as it stands at 0019:
--   users.id is uuid (0001); gen_random_uuid() is already in use as a
--   primary-key default (0014, 0015), so no extension is needed here; no table
--   named push_tokens or notification_preferences exists; the baseline's
--   `notifications` table is the in-app inbox and is untouched by this file.
-- ---------------------------------------------------------------------------

CREATE TABLE push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  -- The push service address. Long: an FCM endpoint runs to a few hundred
  -- characters and a Mozilla one to well over a hundred.
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  -- What the browser said it was, for the user to recognise their own devices.
  -- Free text from a request header: kept short, never trusted for a decision.
  user_agent varchar(300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  last_success_at timestamptz,
  failure_count integer NOT NULL DEFAULT 0,
  disabled_at timestamptz,
  disabled_reason varchar(12),
  -- A push endpoint is an https URL. A plain-http one would send the encrypted
  -- payload over a channel that can be read and rewritten, and no browser hands
  -- one out, so a row carrying one is a row this platform would never be able to
  -- deliver to safely.
  CONSTRAINT push_tokens_endpoint_https CHECK (endpoint ~ '^https://[^[:space:]]+$'),
  CONSTRAINT push_tokens_endpoint_length CHECK (length(endpoint) <= 2048),
  -- Both keys are unpadded base64url, as the browser's getKey() returns them.
  -- p256dh is a 65-byte uncompressed point (87 characters), auth is 16 bytes
  -- (22 characters); the ranges leave room for a browser that pads differently
  -- while still refusing anything that is not that alphabet.
  CONSTRAINT push_tokens_p256dh_shape CHECK (p256dh ~ '^[A-Za-z0-9_-]{40,200}$'),
  CONSTRAINT push_tokens_auth_shape CHECK (auth ~ '^[A-Za-z0-9_-]{10,100}$'),
  CONSTRAINT push_tokens_failure_count_non_negative CHECK (failure_count >= 0),
  -- A disabled row says why it is disabled. A reason with no date, or a date with
  -- no reason, is a row a reader cannot interpret.
  CONSTRAINT push_tokens_disabled_shape CHECK (
    (disabled_at IS NULL) = (disabled_reason IS NULL)
  ),
  CONSTRAINT push_tokens_disabled_reason_known CHECK (
    disabled_reason IS NULL OR disabled_reason IN ('gone', 'failed', 'user')
  )
);

COMMENT ON TABLE push_tokens IS
  'One row per browser push subscription a signed-in user opted into. The endpoint is unique: registering the same endpoint again updates the row instead of adding one.';
COMMENT ON COLUMN push_tokens.user_id IS
  'The account that owns the subscription right now. Re-registering an existing endpoint moves it, because the browser belongs to whoever is signed in on it.';
COMMENT ON COLUMN push_tokens.p256dh IS
  'The subscription public key from PushSubscription.getKey(''p256dh''), base64url. Never returned by the API; needed to encrypt a payload.';
COMMENT ON COLUMN push_tokens.auth IS
  'The subscription auth secret from PushSubscription.getKey(''auth''), base64url. Never returned by the API.';
COMMENT ON COLUMN push_tokens.failure_count IS
  'Consecutive failed deliveries. Reset by a successful one; at 5 the row is disabled with reason failed.';
COMMENT ON COLUMN push_tokens.disabled_at IS
  'When the row stopped being used. NULL means it is live. A row is never deleted: a 410 from the push service is evidence, not noise.';
COMMENT ON COLUMN push_tokens.disabled_reason IS
  'gone: the push service said 404/410. failed: 5 consecutive failures. user: the user turned it off.';

-- One row per endpoint. Not (user_id, endpoint): two rows for one endpoint would
-- mean two sends to one browser, and the browser only ever holds one of them.
CREATE UNIQUE INDEX ux_push_tokens_endpoint ON push_tokens (endpoint);

-- The send path reads the live tokens of one user.
CREATE INDEX idx_push_tokens_user_live ON push_tokens (user_id) WHERE disabled_at IS NULL;

CREATE TABLE notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  build_updates boolean NOT NULL DEFAULT true,
  community_activity boolean NOT NULL DEFAULT true,
  marketplace_updates boolean NOT NULL DEFAULT true,
  product_news boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE notification_preferences IS
  'Per-user push preferences, one row per user, written the first time the user changes one. No row means the column defaults, which push.service.ts applies identically.';
COMMENT ON COLUMN notification_preferences.build_updates IS
  'A saved build finished, failed, or was compared. Default on: it is part of the feature the user used.';
COMMENT ON COLUMN notification_preferences.community_activity IS
  'A comment, reply, like or follow on the user''s own content. Default on.';
COMMENT ON COLUMN notification_preferences.marketplace_updates IS
  'A parts listing the user follows changed. Default on.';
COMMENT ON COLUMN notification_preferences.product_news IS
  'Platform news and announcements. Default OFF: it is marketing, and an opt-in that is already on is not an opt-in.';

-- Down Migration
-- Named drops, no CASCADE: neither table is referenced by anything, and CASCADE
-- would take out whatever came to depend on them without saying so.
DROP TABLE IF EXISTS notification_preferences;
DROP TABLE IF EXISTS push_tokens;
