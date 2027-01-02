-- Up Migration
-- One open community report per reporter/post. The service already refuses
-- self-reports and duplicates; this index makes the duplicate rule hold
-- under concurrent requests too. Existing duplicate open rows, if any in a
-- shared database, must be resolved by a moderator before this can apply;
-- the migration does not delete or invent a resolution.
CREATE UNIQUE INDEX ux_community_reports_open_reporter_post
  ON community_reports (post_id, reporter_id)
  WHERE status = 'open';

-- Down Migration
DROP INDEX ux_community_reports_open_reporter_post;
