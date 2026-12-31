-- Community posts carry one full uncropped photo beside the text; saves and
-- reports are first-class; newsletter subscriptions get their own table.
ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS image_alt text;
CREATE UNIQUE INDEX IF NOT EXISTS ux_likes_user_post ON likes (user_id, post_id) WHERE post_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS community_saves (
  user_id uuid NOT NULL REFERENCES users(id),
  post_id uuid NOT NULL REFERENCES community_posts(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);
CREATE TABLE IF NOT EXISTS community_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES community_posts(id),
  reporter_id uuid NOT NULL REFERENCES users(id),
  reason varchar(200) NOT NULL,
  status varchar(15) NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS newsletter_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email varchar(320) UNIQUE NOT NULL,
  locale_code varchar(10),
  status varchar(15) NOT NULL DEFAULT 'subscribed',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
