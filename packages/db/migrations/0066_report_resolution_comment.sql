-- Up Migration
-- ---------------------------------------------------------------------------
-- 0066 - report resolution: the moderator comment is optional, the recorded
-- resolution reason is the decision type itself.
--
-- Reviewer decision (DTO): closing a report (community or part-offer) no
-- longer requires a written comment. `resolution_reason` records the
-- decision type (`resolved` / `dismissed`) and nothing else; a comment the
-- moderator chooses to write is stored in `resolution_comment` and shown in
-- the admin queue. Community reports gain the resolver columns offer
-- reports already had, so both queues display the same facts.
--
-- Existing closed offer reports hold the old mandatory comment in
-- `resolution_reason`: it moves to `resolution_comment` and the reason
-- becomes the decision type, so no moderator text is lost. Existing closed
-- community reports recorded their text only in audit_logs; their reason
-- becomes the decision type and resolver/time stay NULL (unknown, not
-- invented).
-- ---------------------------------------------------------------------------

ALTER TABLE community_reports
  ADD COLUMN resolved_by uuid REFERENCES users(id) DEFERRABLE,
  ADD COLUMN resolved_at timestamptz,
  ADD COLUMN resolution_reason varchar(15),
  ADD COLUMN resolution_comment varchar(500);

ALTER TABLE part_offer_reports
  ADD COLUMN resolution_comment varchar(500);

UPDATE part_offer_reports
   SET resolution_comment = resolution_reason,
       resolution_reason = status
 WHERE status <> 'open';

UPDATE community_reports
   SET resolution_reason = status
 WHERE status <> 'open';

ALTER TABLE community_reports
  ADD CONSTRAINT ck_community_reports_status
    CHECK (status IN ('open', 'resolved', 'dismissed')),
  ADD CONSTRAINT ck_community_reports_resolution CHECK (
    (status = 'open' AND resolution_reason IS NULL AND resolution_comment IS NULL)
    OR (status <> 'open' AND resolution_reason = status)
  ),
  ADD CONSTRAINT ck_community_reports_comment_not_blank
    CHECK (resolution_comment IS NULL OR btrim(resolution_comment) <> '');

ALTER TABLE part_offer_reports
  ADD CONSTRAINT ck_part_offer_reports_resolution CHECK (
    (status = 'open' AND resolution_reason IS NULL AND resolution_comment IS NULL)
    OR (status <> 'open' AND resolution_reason = status)
  ),
  ADD CONSTRAINT ck_part_offer_reports_comment_not_blank
    CHECK (resolution_comment IS NULL OR btrim(resolution_comment) <> '');

COMMENT ON COLUMN community_reports.resolution_reason IS
  'The decision type that closed the report (resolved/dismissed); the optional moderator comment lives in resolution_comment.';
COMMENT ON COLUMN part_offer_reports.resolution_reason IS
  'The decision type that closed the report (resolved/dismissed); the optional moderator comment lives in resolution_comment.';

-- Down Migration
-- Restore the pre-0066 shape: the comment moves back into the offer
-- report's resolution_reason (NULL when none was written), and the columns
-- 0066 added are dropped. Community resolver facts have no pre-0066 home
-- and are dropped with the columns; the audit rows remain.
ALTER TABLE part_offer_reports
  DROP CONSTRAINT ck_part_offer_reports_comment_not_blank,
  DROP CONSTRAINT ck_part_offer_reports_resolution;
UPDATE part_offer_reports
   SET resolution_reason = resolution_comment
 WHERE status <> 'open';
ALTER TABLE part_offer_reports DROP COLUMN resolution_comment;

ALTER TABLE community_reports
  DROP CONSTRAINT ck_community_reports_comment_not_blank,
  DROP CONSTRAINT ck_community_reports_resolution,
  DROP CONSTRAINT ck_community_reports_status,
  DROP COLUMN resolution_comment,
  DROP COLUMN resolution_reason,
  DROP COLUMN resolved_at,
  DROP COLUMN resolved_by;
