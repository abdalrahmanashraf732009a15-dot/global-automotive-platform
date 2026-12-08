-- Up Migration
-- ---------------------------------------------------------------------------
-- 0007: a batch of catalogue data is a recorded object.
--
-- Phase 3 of the mission asks for a repeatable way to add cars: a clear mechanism for
-- adding new batches, with the data checked before it goes in, and the source and the
-- verification date documented. The import already refuses a row it cannot store and
-- records the refusal; what it could not record was the batch itself.
--
-- A batch is a manifest under data/batches/: the files it contains, each file's sha256,
-- its make/model/market, the source urls it was read from and the date it was retrieved,
-- plus how many rows it holds. The importer verifies the manifest against the tree before
-- it writes anything, so a file edited after the manifest was reviewed is refused instead
-- of imported quietly. The batch, its manifest hash and the run that applied it are all
-- kept, which is what makes "which data went in, when, from where" answerable later.
--
-- Nothing here deletes data, and no existing row changes meaning.
-- ---------------------------------------------------------------------------

CREATE TABLE "dataset_batches" (
  "id" varchar(80) PRIMARY KEY,
  "description" text NOT NULL,
  "manifest_sha256" char(64) NOT NULL,
  "file_count" int NOT NULL,
  "row_count" int NOT NULL,
  "first_retrieved_at" date,
  "last_retrieved_at" date,
  "created_at" timestamptz NOT NULL DEFAULT (now())
);

-- A batch that holds nothing is not a batch: it is a mistake that would otherwise look
-- like a successful import.
ALTER TABLE "dataset_batches" ADD CONSTRAINT ck_batch_has_content
  CHECK ("file_count" > 0 AND "row_count" > 0);

ALTER TABLE "dataset_batches" ADD CONSTRAINT ck_batch_retrieved_range
  CHECK (
    "first_retrieved_at" IS NULL
    OR "last_retrieved_at" IS NULL
    OR "first_retrieved_at" <= "last_retrieved_at"
  );

ALTER TABLE "dataset_import_runs" ADD COLUMN "batch_id" varchar(80);
ALTER TABLE "dataset_import_runs" ADD COLUMN "manifest_sha256" char(64);

ALTER TABLE "dataset_import_runs" ADD CONSTRAINT fk_import_run_batch
  FOREIGN KEY ("batch_id") REFERENCES "dataset_batches" ("id")
  ON DELETE RESTRICT DEFERRABLE INITIALLY IMMEDIATE;

CREATE INDEX "ix_import_run_batch" ON "dataset_import_runs" ("batch_id", "started_at" DESC);

-- Down Migration
DROP INDEX IF EXISTS "ix_import_run_batch";
ALTER TABLE "dataset_import_runs" DROP CONSTRAINT IF EXISTS fk_import_run_batch;
ALTER TABLE "dataset_import_runs" DROP COLUMN IF EXISTS "manifest_sha256";
ALTER TABLE "dataset_import_runs" DROP COLUMN IF EXISTS "batch_id";
DROP TABLE IF EXISTS "dataset_batches" CASCADE;
