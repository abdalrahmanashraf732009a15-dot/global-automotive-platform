-- Up Migration
-- ---------------------------------------------------------------------------
-- 0014: dataset_row_id stops being unique.
--
-- 0006 made dataset_row_id a unique key. At the time it was the only identity a configuration
-- had, so the uniqueness was what stopped a re-run from duplicating the catalogue: one
-- fingerprint, one row.
--
-- 0013 moved identity to row_identity (production year, trim, and for a model-level row the
-- powertrain). That is what stops a duplicate now: the importer looks a row up by identity, and
-- a second row with the same identity inside one batch is refused with duplicate_in_batch,
-- backed by uq_vcfg_row_identity in the database. The fingerprint no longer carries that job,
-- and keeping it unique forbids something legitimate: two rows on different trims that happen
-- to share every value (a grade whose price, engine and dimensions are identical to another)
-- hash to the same fingerprint and cannot both exist.
--
-- So the column stays as provenance - which file and which values a row was last written from -
-- and loses the uniqueness. What protected the catalogue is not weakened: identity is unique,
-- and it is identity the importer and the constraints now enforce.
-- ---------------------------------------------------------------------------

DROP INDEX IF EXISTS "uq_vcfg_dataset_row";
CREATE INDEX IF NOT EXISTS "ix_vcfg_dataset_row" ON "vehicle_configurations" ("dataset_row_id")
  WHERE "dataset_row_id" IS NOT NULL;

-- Down Migration
-- ---------------------------------------------------------------------------
-- Restores the 0006 key. It will refuse to apply if two rows already share a fingerprint,
-- which is the honest outcome: the data would have to lose a row to satisfy the old rule.
-- ---------------------------------------------------------------------------

DROP INDEX IF EXISTS "ix_vcfg_dataset_row";
CREATE UNIQUE INDEX "uq_vcfg_dataset_row" ON "vehicle_configurations" ("dataset_row_id")
  WHERE "dataset_row_id" IS NOT NULL;
