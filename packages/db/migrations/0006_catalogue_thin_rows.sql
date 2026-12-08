-- Up Migration
-- ---------------------------------------------------------------------------
-- 0006: a catalogue row that can be thin.
--
-- The curated dataset under data/vehicles/ is now the product's read source, and its
-- rows are deliberately incomplete: 4 of 34 fields at the minimum, a median of 17, and
-- nothing invented to fill the rest. The 0001 model could not store such a row without
-- fabricating a transmission, a drivetrain, a generation code and an engine code, so this
-- migration makes every one of those components optional, gives "missing" a vocabulary,
-- and adds the two tables the import needs (prices and market aliases) plus its audit log.
--
-- Nothing here deletes data. Every existing row keeps its meaning:
--   * a configuration with all three components becomes powertrain_state 'complete',
--   * every existing trim is a 'named_trim',
--   * every existing spec row is value_state 'value' with the same value it had,
--   * the five seeded generations keep their codes, recorded as 'public_reference'
--     because the seed's own notes say the cited documents do not print them.
--
-- The 0003 spec-block key is redefined in this same migration, and not later: its key was
-- built with concat_ws, which drops NULL arguments, so the moment the components became
-- nullable two thin rows with no powertrain and the same dimensions in one production year
-- would have produced the same key and the second would have been rejected as a duplicate.
-- The key now carries an explicit placeholder for every missing component, the same way it
-- already did for the four dimension columns.
-- ---------------------------------------------------------------------------

-- ---------- new vocabulary ----------

CREATE TYPE "powertrain_state" AS ENUM ('complete', 'partial', 'unknown');
CREATE TYPE "trim_kind" AS ENUM ('named_trim', 'model_level');
CREATE TYPE "code_source" AS ENUM ('printed_in_source', 'public_reference', 'unknown');
CREATE TYPE "spec_value_state" AS ENUM (
  'value', 'unavailable', 'not_recorded', 'unknown', 'not_applicable'
);
CREATE TYPE "price_kind" AS ENUM ('official', 'dealer');

-- ---------- generations and engines: stop forcing an invented code ----------

ALTER TABLE "generations" ALTER COLUMN "code" DROP NOT NULL;
ALTER TABLE "generations" ALTER COLUMN "start_year" DROP NOT NULL;
ALTER TABLE "generations" ADD COLUMN "code_source" code_source NOT NULL DEFAULT 'unknown';

-- The five seeded generations carry a code that the cited brochures do not print
-- (packages/db/seed/vehicles.json, generation.codeNote). Recording that honestly.
UPDATE "generations" SET "code_source" = 'public_reference' WHERE "code" IS NOT NULL;

ALTER TABLE "engines" ALTER COLUMN "engine_code" DROP NOT NULL;

-- The printed engine sentence ("1.5L, 3-CYLINDER, PETROL, DUAL VVT-I, 119 HP, 148 Nm") is
-- the evidence for the numbers beside it, so it must survive whole. 120 characters
-- truncated it for some rows.
ALTER TABLE "engines" ALTER COLUMN "name" TYPE text;

-- `type` was NOT NULL, which forced a category on a transmission the page only described
-- in prose. A code without a type is now storable; the printed sentence stays a spec fact.
ALTER TABLE "transmissions" ALTER COLUMN "type" DROP NOT NULL;

-- ---------- production years: a year the page does not print ----------
--
-- `model_year` was NOT NULL, so a car whose page prints no model year could not be stored
-- at all: 19 of the dataset's 82 rows, and 14 of its 35 models, would have been dropped.
-- The year is a spec like any other, and the reviewer's decision was that a spec may be
-- absent with a stated state, so the row is stored with the year unknown instead of being
-- thrown away. The unique key stays for the years that are known.
ALTER TABLE "production_years" ALTER COLUMN "model_year" DROP NOT NULL;
DROP INDEX "uq_production_year";
CREATE UNIQUE INDEX "uq_production_year" ON "production_years" ("generation_id", "market_id", "model_year")
  WHERE "model_year" IS NOT NULL;

-- ---------- trims: a row that has no trim name ----------

ALTER TABLE "trims" ALTER COLUMN "name" DROP NOT NULL;
ALTER TABLE "trims" ADD COLUMN "trim_kind" trim_kind NOT NULL DEFAULT 'named_trim';
ALTER TABLE "trims" ADD COLUMN "body_style" varchar(60);

ALTER TABLE "trims" ADD CONSTRAINT ck_trim_name_matches_kind
  CHECK (
    ("trim_kind" = 'named_trim' AND "name" IS NOT NULL)
    OR ("trim_kind" = 'model_level' AND "name" IS NULL)
  );

-- A model-level row is not a trim with a made-up name: it is a row with no name, and the
-- uniqueness rule for named trims is now partial so two model-level rows can coexist.
DROP INDEX "uq_trim_name";
CREATE UNIQUE INDEX "uq_trim_name" ON "trims" ("production_year_id", "name")
  WHERE "trim_kind" = 'named_trim';

-- ---------- vehicle_configurations: components become optional ----------

ALTER TABLE "vehicle_configurations" ALTER COLUMN "engine_configuration_id" DROP NOT NULL;
ALTER TABLE "vehicle_configurations" ALTER COLUMN "transmission_id" DROP NOT NULL;
ALTER TABLE "vehicle_configurations" ALTER COLUMN "drivetrain_id" DROP NOT NULL;

ALTER TABLE "vehicle_configurations" ADD COLUMN "powertrain_state" powertrain_state
  NOT NULL DEFAULT 'complete';

-- The state cannot lie about the columns, in either direction.
ALTER TABLE "vehicle_configurations" ADD CONSTRAINT ck_vcfg_powertrain_state
  CHECK (
    ("powertrain_state" = 'complete'
      AND "engine_configuration_id" IS NOT NULL
      AND "transmission_id" IS NOT NULL
      AND "drivetrain_id" IS NOT NULL)
    OR ("powertrain_state" = 'unknown'
      AND "engine_configuration_id" IS NULL
      AND "transmission_id" IS NULL
      AND "drivetrain_id" IS NULL)
    OR ("powertrain_state" = 'partial'
      AND num_nonnulls("engine_configuration_id", "transmission_id", "drivetrain_id") BETWEEN 1 AND 2)
  );

-- The identity of a catalogue row as the dataset defines it, so an import can be re-run
-- without creating duplicates and can repair a row that was deleted by hand.
ALTER TABLE "vehicle_configurations" ADD COLUMN "dataset_row_id" varchar(64);
CREATE UNIQUE INDEX "uq_vcfg_dataset_row" ON "vehicle_configurations" ("dataset_row_id")
  WHERE "dataset_row_id" IS NOT NULL;

-- ---------- engine_configurations: numbers that carry a basis ----------

ALTER TABLE "engine_configurations" ADD COLUMN "power_ps" numeric(6,1);
ALTER TABLE "engine_configurations" ADD COLUMN "power_basis" varchar(20);
ALTER TABLE "engine_configurations" ADD COLUMN "torque_basis" varchar(30);
ALTER TABLE "engine_configurations" ADD COLUMN "torque_front_nm" numeric(6,1);
ALTER TABLE "engine_configurations" ADD COLUMN "torque_rear_nm" numeric(6,1);

ALTER TABLE "engine_configurations" ADD CONSTRAINT ck_ecfg_power_basis
  CHECK ("power_basis" IS NULL OR "power_basis" IN ('engine', 'combined'));

-- ---------- dimensions: the second width ----------

ALTER TABLE "dimensions" ADD COLUMN "width_with_mirrors_mm" int;

-- ---------- markets: the prose the dataset carries ----------

ALTER TABLE "markets" ADD COLUMN "notes" text;

CREATE TABLE "market_aliases" (
  "alias" text PRIMARY KEY,
  "market_id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT (now())
);

ALTER TABLE "market_aliases" ADD FOREIGN KEY ("market_id") REFERENCES "markets" ("id")
  DEFERRABLE INITIALLY IMMEDIATE;

-- ---------- vehicle_specifications: the missing-value vocabulary ----------

ALTER TABLE "vehicle_specifications" ADD COLUMN "value_state" spec_value_state
  NOT NULL DEFAULT 'value';
ALTER TABLE "vehicle_specifications" ADD COLUMN "evidence" text;
ALTER TABLE "vehicle_specifications" ADD COLUMN "retrieved_at" date;

-- Replaces ck_vspec_exactly_one_value: a row that is not a value carries neither column,
-- and a row that is a value carries exactly one of them. One constraint, both directions,
-- so a missing value can never be stored as 0 or as an empty string.
ALTER TABLE "vehicle_specifications" DROP CONSTRAINT "ck_vspec_exactly_one_value";
ALTER TABLE "vehicle_specifications" ADD CONSTRAINT ck_vspec_state_matches_value
  CHECK (
    (("value_state" = 'value')
      = ((("value_number" IS NOT NULL)::int + ("value_text" IS NOT NULL)::int) = 1))
  );

-- ---------- prices ----------

CREATE TABLE "vehicle_prices" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "vehicle_configuration_id" uuid NOT NULL,
  "market_id" uuid NOT NULL,
  "currency" char(3) NOT NULL,
  "amount_min" numeric(12,2),
  "amount_max" numeric(12,2),
  "price_kind" price_kind NOT NULL,
  "source_id" uuid,
  "retrieved_at" date,
  "notes" text,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now())
);

ALTER TABLE "vehicle_prices" ADD FOREIGN KEY ("vehicle_configuration_id")
  REFERENCES "vehicle_configurations" ("id") DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "vehicle_prices" ADD FOREIGN KEY ("market_id") REFERENCES "markets" ("id")
  DEFERRABLE INITIALLY IMMEDIATE;
ALTER TABLE "vehicle_prices" ADD FOREIGN KEY ("source_id") REFERENCES "data_sources" ("id")
  DEFERRABLE INITIALLY IMMEDIATE;

ALTER TABLE "vehicle_prices" ADD CONSTRAINT ck_vprice_has_amount
  CHECK ("amount_min" IS NOT NULL OR "amount_max" IS NOT NULL);
ALTER TABLE "vehicle_prices" ADD CONSTRAINT ck_vprice_range
  CHECK ("amount_min" IS NULL OR "amount_max" IS NULL OR "amount_max" >= "amount_min");

CREATE INDEX "ix_vprice_config_market" ON "vehicle_prices" ("vehicle_configuration_id", "market_id");
CREATE UNIQUE INDEX "uq_vprice_config_market_kind" ON "vehicle_prices"
  ("vehicle_configuration_id", "market_id", "price_kind");

-- ---------- the import's own audit trail ----------

CREATE TABLE "dataset_import_runs" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "started_at" timestamptz NOT NULL DEFAULT (now()),
  "finished_at" timestamptz,
  "source_path" text NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'running',
  "files_seen" int NOT NULL DEFAULT 0,
  "rows_seen" int NOT NULL DEFAULT 0,
  "rows_inserted" int NOT NULL DEFAULT 0,
  "rows_updated" int NOT NULL DEFAULT 0,
  "rows_unchanged" int NOT NULL DEFAULT 0,
  "rows_rejected" int NOT NULL DEFAULT 0,
  "notes" text
);

ALTER TABLE "dataset_import_runs" ADD CONSTRAINT ck_import_run_status
  CHECK ("status" IN ('running', 'completed', 'failed'));

CREATE TABLE "dataset_import_rejections" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  "run_id" uuid NOT NULL,
  "file_path" text NOT NULL,
  "make" varchar(120),
  "model" varchar(120),
  "variant" varchar(200),
  "reason_code" varchar(60) NOT NULL,
  "reason" text NOT NULL,
  "details" jsonb,
  "created_at" timestamptz NOT NULL DEFAULT (now())
);

ALTER TABLE "dataset_import_rejections" ADD FOREIGN KEY ("run_id")
  REFERENCES "dataset_import_runs" ("id") ON DELETE CASCADE DEFERRABLE INITIALLY IMMEDIATE;

CREATE INDEX "ix_import_rejection_run" ON "dataset_import_rejections" ("run_id", "reason_code");

-- ---------- search: normalised trigram, not full text ----------
--
-- Postgres has no Arabic stemmer, so full-text search would need a custom dictionary
-- before it could help an Arabic-first catalogue. Trigram matching needs none, handles
-- substrings and short names, and works on the two scripts at once. The normaliser folds
-- the Arabic letter variants and strips the diacritics that make the same model name
-- arrive spelled three ways, and it is IMMUTABLE so it can be indexed.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION normalize_search(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT btrim(regexp_replace(
    translate(
      translate(p_text, 'أإآٱىة', 'اااايه'),
      'ًٌٍَُِّْـ', ''
    ),
    '\s+', ' ', 'g'))
$$;

COMMENT ON FUNCTION normalize_search(text) IS
  'Search normalisation: Arabic letter variants folded (أإآٱ -> ا, ى -> ي, ة -> ه), diacritics and tatweel removed, whitespace collapsed. IMMUTABLE so it can back an index; applied to both the indexed text and the query.';

CREATE INDEX "ix_brand_name_trgm" ON "brands"
  USING gin (normalize_search("name") gin_trgm_ops);
CREATE INDEX "ix_model_name_trgm" ON "vehicle_models"
  USING gin (normalize_search("name") gin_trgm_ops);
CREATE INDEX "ix_trim_name_trgm" ON "trims"
  USING gin (normalize_search("name") gin_trgm_ops);

-- ---------- filters: the columns the list actually filters and sorts on ----------

CREATE INDEX "ix_model_brand" ON "vehicle_models" ("brand_id");
CREATE INDEX "ix_pyear_market_year" ON "production_years" ("market_id", "model_year");
CREATE INDEX "ix_trim_body_style" ON "trims" ("body_style");
CREATE INDEX "ix_ecfg_engine" ON "engine_configurations" ("engine_id");
CREATE INDEX "ix_engine_fuel" ON "engines" ("fuel_type");

-- ---------- 0003: the spec-block key with nullable components ----------
--
-- Same function, one change: every component that can now be NULL contributes a
-- placeholder to the key instead of vanishing from it. Without this, concat_ws would
-- collapse two different thin rows into one key.
CREATE OR REPLACE FUNCTION assert_spec_block_unique(p_configuration uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_py        uuid;
  v_engine    uuid;
  v_trans     uuid;
  v_drive     uuid;
  v_len       int;
  v_wid       int;
  v_hgt       int;
  v_wb        int;
  v_eng_key   text;
  v_tr_key    text;
  v_dr_key    text;
  v_key       text;
  v_dup       uuid;
BEGIN
  SELECT t.production_year_id, c.engine_configuration_id, c.transmission_id, c.drivetrain_id
    INTO v_py, v_engine, v_trans, v_drive
    FROM vehicle_configurations c
    JOIN trims t ON t.id = c.trim_id
   WHERE c.id = p_configuration;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT d.length_mm, d.width_mm, d.height_mm, d.wheelbase_mm
    INTO v_len, v_wid, v_hgt, v_wb
    FROM dimensions d
   WHERE d.vehicle_configuration_id = p_configuration;

  v_eng_key := engine_identity_key(v_engine);
  v_tr_key  := transmission_identity_key(v_trans);
  v_dr_key  := drivetrain_identity_key(v_drive);

  -- A missing component is a value in the key, not an omission from it. Since 0006 a
  -- configuration may carry no engine, no transmission or no drivetrain at all, and two
  -- such rows in one production year are the same spec block only if everything else
  -- matches too.
  v_key := concat_ws('#', v_py,
                     coalesce(v_eng_key, '-'), coalesce(v_tr_key, '-'), coalesce(v_dr_key, '-'),
                     coalesce(v_len::text, '-'), coalesce(v_wid::text, '-'),
                     coalesce(v_hgt::text, '-'), coalesce(v_wb::text, '-'));

  PERFORM pg_advisory_xact_lock(hashtextextended(v_key, 0));

  SELECT c2.id
    INTO v_dup
    FROM vehicle_configurations c2
    JOIN trims t2 ON t2.id = c2.trim_id
    LEFT JOIN dimensions d2 ON d2.vehicle_configuration_id = c2.id
   WHERE c2.id <> p_configuration
     AND t2.production_year_id        IS NOT DISTINCT FROM v_py
     AND d2.length_mm                 IS NOT DISTINCT FROM v_len
     AND d2.width_mm                  IS NOT DISTINCT FROM v_wid
     AND d2.height_mm                 IS NOT DISTINCT FROM v_hgt
     AND d2.wheelbase_mm              IS NOT DISTINCT FROM v_wb
     AND engine_identity_key(c2.engine_configuration_id)  IS NOT DISTINCT FROM v_eng_key
     AND transmission_identity_key(c2.transmission_id)    IS NOT DISTINCT FROM v_tr_key
     AND drivetrain_identity_key(c2.drivetrain_id)        IS NOT DISTINCT FROM v_dr_key
   LIMIT 1;

  IF v_dup IS NOT NULL THEN
    RAISE EXCEPTION
      'spec block already stored on configuration %: same engine, transmission, drivetrain and dimensions in production year %',
      v_dup, v_py
      USING ERRCODE = 'unique_violation';
  END IF;
END $$;

COMMENT ON FUNCTION assert_spec_block_unique(uuid) IS
  'D3: rejects a second configuration with the same engine, transmission, drivetrain and dimensions in one production year, whatever the trim. Compares every component NULL-safely, including the components 0006 made optional, and serialises writers with an advisory lock.';

-- Down Migration

DROP INDEX IF EXISTS "ix_engine_fuel";
DROP INDEX IF EXISTS "ix_ecfg_engine";
DROP INDEX IF EXISTS "ix_trim_body_style";
DROP INDEX IF EXISTS "ix_pyear_market_year";
DROP INDEX IF EXISTS "ix_model_brand";
DROP INDEX IF EXISTS "ix_trim_name_trgm";
DROP INDEX IF EXISTS "ix_model_name_trgm";
DROP INDEX IF EXISTS "ix_brand_name_trgm";
DROP FUNCTION IF EXISTS normalize_search(text);
-- pg_trgm is left installed: another object may use it, and dropping an extension the
-- database shares is not this migration's call.

DROP TABLE IF EXISTS "dataset_import_rejections" CASCADE;
DROP TABLE IF EXISTS "dataset_import_runs" CASCADE;
DROP TABLE IF EXISTS "vehicle_prices" CASCADE;
DROP TABLE IF EXISTS "market_aliases" CASCADE;

ALTER TABLE "vehicle_specifications" DROP CONSTRAINT IF EXISTS ck_vspec_state_matches_value;
ALTER TABLE "vehicle_specifications" ADD CONSTRAINT ck_vspec_exactly_one_value
  CHECK ((value_number IS NOT NULL)::int + (value_text IS NOT NULL)::int = 1);
ALTER TABLE "vehicle_specifications" DROP COLUMN IF EXISTS "retrieved_at";
ALTER TABLE "vehicle_specifications" DROP COLUMN IF EXISTS "evidence";
ALTER TABLE "vehicle_specifications" DROP COLUMN IF EXISTS "value_state";

ALTER TABLE "markets" DROP COLUMN IF EXISTS "notes";

ALTER TABLE "dimensions" DROP COLUMN IF EXISTS "width_with_mirrors_mm";

ALTER TABLE "engine_configurations" DROP CONSTRAINT IF EXISTS ck_ecfg_power_basis;
ALTER TABLE "engine_configurations" DROP COLUMN IF EXISTS "torque_rear_nm";
ALTER TABLE "engine_configurations" DROP COLUMN IF EXISTS "torque_front_nm";
ALTER TABLE "engine_configurations" DROP COLUMN IF EXISTS "torque_basis";
ALTER TABLE "engine_configurations" DROP COLUMN IF EXISTS "power_basis";
ALTER TABLE "engine_configurations" DROP COLUMN IF EXISTS "power_ps";

DROP INDEX IF EXISTS "uq_vcfg_dataset_row";
ALTER TABLE "vehicle_configurations" DROP COLUMN IF EXISTS "dataset_row_id";
ALTER TABLE "vehicle_configurations" DROP CONSTRAINT IF EXISTS ck_vcfg_powertrain_state;
ALTER TABLE "vehicle_configurations" DROP COLUMN IF EXISTS "powertrain_state";
ALTER TABLE "vehicle_configurations" ALTER COLUMN "drivetrain_id" SET NOT NULL;
ALTER TABLE "vehicle_configurations" ALTER COLUMN "transmission_id" SET NOT NULL;
ALTER TABLE "vehicle_configurations" ALTER COLUMN "engine_configuration_id" SET NOT NULL;

DROP INDEX "uq_trim_name";
CREATE UNIQUE INDEX "uq_trim_name" ON "trims" ("production_year_id", "name");
ALTER TABLE "trims" DROP CONSTRAINT IF EXISTS ck_trim_name_matches_kind;
ALTER TABLE "trims" DROP COLUMN IF EXISTS "body_style";
ALTER TABLE "trims" DROP COLUMN IF EXISTS "trim_kind";
ALTER TABLE "trims" ALTER COLUMN "name" SET NOT NULL;

ALTER TABLE "engines" ALTER COLUMN "name" TYPE varchar(120);
DROP INDEX "uq_production_year";
CREATE UNIQUE INDEX "uq_production_year" ON "production_years" ("generation_id", "market_id", "model_year");
ALTER TABLE "production_years" ALTER COLUMN "model_year" SET NOT NULL;
ALTER TABLE "transmissions" ALTER COLUMN "type" SET NOT NULL;
ALTER TABLE "engines" ALTER COLUMN "engine_code" SET NOT NULL;

ALTER TABLE "generations" DROP COLUMN IF EXISTS "code_source";
ALTER TABLE "generations" ALTER COLUMN "start_year" SET NOT NULL;
ALTER TABLE "generations" ALTER COLUMN "code" SET NOT NULL;

DROP TYPE IF EXISTS "price_kind";
DROP TYPE IF EXISTS "spec_value_state";
DROP TYPE IF EXISTS "code_source";
DROP TYPE IF EXISTS "trim_kind";
DROP TYPE IF EXISTS "powertrain_state";

-- The 0003 key goes back to the version it had before this migration (concat_ws without
-- placeholders), which is only correct while every component is mandatory again.
CREATE OR REPLACE FUNCTION assert_spec_block_unique(p_configuration uuid) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
  v_py        uuid;
  v_engine    uuid;
  v_trans     uuid;
  v_drive     uuid;
  v_len       int;
  v_wid       int;
  v_hgt       int;
  v_wb        int;
  v_eng_key   text;
  v_tr_key    text;
  v_dr_key    text;
  v_key       text;
  v_dup       uuid;
BEGIN
  SELECT t.production_year_id, c.engine_configuration_id, c.transmission_id, c.drivetrain_id
    INTO v_py, v_engine, v_trans, v_drive
    FROM vehicle_configurations c
    JOIN trims t ON t.id = c.trim_id
   WHERE c.id = p_configuration;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT d.length_mm, d.width_mm, d.height_mm, d.wheelbase_mm
    INTO v_len, v_wid, v_hgt, v_wb
    FROM dimensions d
   WHERE d.vehicle_configuration_id = p_configuration;

  v_eng_key := engine_identity_key(v_engine);
  v_tr_key  := transmission_identity_key(v_trans);
  v_dr_key  := drivetrain_identity_key(v_drive);
  v_key := concat_ws('#', v_py, v_eng_key, v_tr_key, v_dr_key,
                     coalesce(v_len::text, '-'), coalesce(v_wid::text, '-'),
                     coalesce(v_hgt::text, '-'), coalesce(v_wb::text, '-'));

  PERFORM pg_advisory_xact_lock(hashtextextended(v_key, 0));

  SELECT c2.id
    INTO v_dup
    FROM vehicle_configurations c2
    JOIN trims t2 ON t2.id = c2.trim_id
    LEFT JOIN dimensions d2 ON d2.vehicle_configuration_id = c2.id
   WHERE c2.id <> p_configuration
     AND t2.production_year_id        IS NOT DISTINCT FROM v_py
     AND d2.length_mm                 IS NOT DISTINCT FROM v_len
     AND d2.width_mm                  IS NOT DISTINCT FROM v_wid
     AND d2.height_mm                 IS NOT DISTINCT FROM v_hgt
     AND d2.wheelbase_mm              IS NOT DISTINCT FROM v_wb
     AND engine_identity_key(c2.engine_configuration_id)  IS NOT DISTINCT FROM v_eng_key
     AND transmission_identity_key(c2.transmission_id)    IS NOT DISTINCT FROM v_tr_key
     AND drivetrain_identity_key(c2.drivetrain_id)        IS NOT DISTINCT FROM v_dr_key
   LIMIT 1;

  IF v_dup IS NOT NULL THEN
    RAISE EXCEPTION
      'spec block already stored on configuration %: same engine, transmission, drivetrain and dimensions in production year %',
      v_dup, v_py
      USING ERRCODE = 'unique_violation';
  END IF;
END $$;
