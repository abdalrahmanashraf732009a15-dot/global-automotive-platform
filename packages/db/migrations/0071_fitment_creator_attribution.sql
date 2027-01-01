-- Up Migration
-- Fitments live on a definition shared between dealers, so separation of
-- duties needs to know who declared a claim and who wrote its source note:
-- a reviewer who is also a dealer must not raise their own claim to
-- reviewed/OEM through another dealer's offer on the same definition.
-- Legacy rows keep NULL attribution and are not raisable until a dealer
-- other than the reviewer re-declares the source note.
ALTER TABLE part_fitments
  ADD COLUMN created_by_user_id uuid REFERENCES users(id) DEFERRABLE,
  ADD COLUMN source_note_by_user_id uuid REFERENCES users(id) DEFERRABLE;

-- Down Migration
ALTER TABLE part_fitments
  DROP COLUMN source_note_by_user_id,
  DROP COLUMN created_by_user_id;
