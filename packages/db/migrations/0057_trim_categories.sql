-- Up Migration
-- ---------------------------------------------------------------------------
-- 0057 — a named trim category holds many configurations
--
-- NUMBER: the register in docs/migrations-numbering.md runs to 0056 (0053 and 0054 are
-- not listed there; 0049 is held by separate work; 0056 is reserved by PR #325, open,
-- merged nowhere, applied nowhere). 0057 is unused and unclaimed: no file, document,
-- pull request or register row mentions it. Under the register's rule 2 a number outside
-- the approved range needs the owner's explicit approval, so this file claims no number
-- by existing: the reservation row and the decisions-log line belong to the change that
-- actually creates it.
--
-- Why: 0008 made one configuration per trim, because the owner's rule at the time
-- named the car row (brand, model, trim, market, model year) as the unique thing.
-- A named category with three engines therefore cannot be stored: each engine needs
-- its own trim row, and two rows cannot carry the same name in one production year
-- (uq_trim_name, 0001). The only alternatives are an invented composite name
-- ("Sport V6") or dropping a real powertrain. Both are refused by the current order:
-- no invented name, and every documented configuration lands.
--
-- What: the category layer stays `trims`, which already carries every reference
-- (vehicle_configurations, vehicle_images, vehicle_3d_models, compatibility_records).
-- It stops being one-to-one with a configuration. uq_vehicle_config (trim, engine
-- configuration, transmission, drivetrain) NULLS NOT DISTINCT (0047) becomes the
-- configuration key, which is what 0003 originally described.
--
-- This migration replaces 0008's rule with the owner's current one. It does NOT
-- delete 0008's index silently: the down migration recreates it, and a database that
-- already holds a category with two configurations refuses that rollback rather than
-- merging or deleting rows.
--
-- Provenance (the order's first condition: every category with its source): the same
-- five columns 0045 put on a configuration, plus retrieved_at the way 0053 put it on a
-- generation. NULL means no source was recorded; it is never invented, and no existing
-- row is backfilled.
--
-- body_style: a printed trim designation often carries the body ("Wrangler Rubicon
-- (four-door)"). Stripping it into the name keeps an editorial string; dropping it
-- merges a two-door and a four-door into one category. It gets its own nullable column
-- on the configuration, stated only when the document states it.
--
-- What this does NOT do, stated so it is not read as more than it is:
-- * it writes no row, backfills no column and reinterprets no existing trim;
-- * it does not change the importer, the API, search, or any read path. A retired row
--   is invisible only once a reader filters on lifecycle, and that filter is the API
--   change, not this file;
-- * it does not prove anything about production. Applying it to a live database is
--   not shown to be safe by anything here;
-- * catalog_aliases is polymorphic on purpose (four kinds of old row can be replaced),
--   so no foreign key can enforce its targets. A resolver function and a test per kind
--   are the enforcement, and they are not in this file.
--
-- Rollback: refuses while any row 0057 created or changed still holds data, then
-- recreates 0047's four-column key and 0008's per-trim index with their original
-- comments, and drops the alias table, the enums and the added columns. Nothing is
-- deleted from trims or vehicle_configurations in either direction.
--
-- On comments: the rollback fingerprint in packages/db/src/test-rollback.ts hashes
-- tables, columns, constraints, indexes, triggers, functions and enums, and NOT object
-- comments. Comments are therefore outside the contract that test enforces; they are
-- restored here anyway so that a down-then-up leaves the catalogue exactly as 0008 and
-- 0047 wrote it, comments included.
-- ---------------------------------------------------------------------------

-- A. a category holds many configurations
DROP INDEX IF EXISTS uq_vehicle_config_per_trim;

-- B. a category states its source and its lifecycle
CREATE TYPE trim_lifecycle AS ENUM ('active', 'superseded', 'withdrawn');

ALTER TABLE trims
  ADD COLUMN source_id uuid,
  ADD COLUMN source_url character varying(500),
  ADD COLUMN retrieved_at date,
  ADD COLUMN source_system text,
  ADD COLUMN source_record_id text,
  ADD COLUMN lifecycle trim_lifecycle NOT NULL DEFAULT 'active';

ALTER TABLE trims
  ADD CONSTRAINT trims_source_id_fkey FOREIGN KEY (source_id) REFERENCES data_sources (id) DEFERRABLE;

CREATE UNIQUE INDEX uq_trim_source_record
  ON trims (source_system, source_record_id)
  WHERE source_system IS NOT NULL AND source_record_id IS NOT NULL AND lifecycle = 'active';

-- The name keys are rebuilt too. A retired category keeps its row and its references,
-- and with the old keys it also kept its name and its unnamed slot, so the replacement
-- could never be written under the same name in the same year. Both keys are now
-- partial on active rows; the definitions and the comments are otherwise 0001's and
-- 0044's, word for word.
DROP INDEX uq_trim_name;
CREATE UNIQUE INDEX uq_trim_name
  ON trims (production_year_id, name)
  WHERE lifecycle = 'active';

DROP INDEX uq_trim_name_null;
CREATE UNIQUE INDEX uq_trim_name_null
  ON trims (production_year_id)
  WHERE name IS NULL AND lifecycle = 'active';

COMMENT ON INDEX uq_trim_name_null IS
  'One active unnamed trim per production year. uq_trim_name cannot express this because two NULLs are not equal (0044, import fix §5); partial on active since 0057.';

CREATE INDEX ix_trims_lifecycle ON trims (lifecycle) WHERE lifecycle <> 'active';

COMMENT ON COLUMN trims.lifecycle IS
  'active: the category the catalogue serves. superseded: replaced by another row, kept for its references. withdrawn: decided off the page.';
COMMENT ON COLUMN trims.source_url IS
  'The page or document the category name was read from. NULL means no source was recorded.';

-- C. a configuration states its lifecycle and its body
CREATE TYPE config_lifecycle AS ENUM ('active', 'superseded', 'withdrawn');

ALTER TABLE vehicle_configurations
  ADD COLUMN lifecycle config_lifecycle NOT NULL DEFAULT 'active',
  ADD COLUMN body_style character varying(40);

CREATE INDEX ix_vcfg_lifecycle ON vehicle_configurations (lifecycle) WHERE lifecycle <> 'active';

-- 0045's record key is rebuilt partial on active rows: a retired configuration must not
-- keep owning its source record, or a re-import finds the retired row and updates it
-- instead of writing the replacement.
DROP INDEX uq_vehicle_config_source_record;
CREATE UNIQUE INDEX uq_vehicle_config_source_record
  ON vehicle_configurations (source_system, source_record_id)
  WHERE source_system IS NOT NULL AND source_record_id IS NOT NULL AND lifecycle = 'active';

COMMENT ON INDEX uq_vehicle_config_source_record IS
  'One active row per source record. Partial, so rows with no record behind them are allowed and a retired row does not hold its record (0045; partial on active since 0057).';

-- The configuration key is rebuilt, not assumed. 0047 left it as
-- (trim, engine configuration, transmission, drivetrain) NULLS NOT DISTINCT; a
-- configuration that differs only by the body its document states is a different
-- configuration, so body_style joins the key. The index keeps its name because
-- readers and the importer refer to it by name.
DROP INDEX IF EXISTS uq_vehicle_config;
CREATE UNIQUE INDEX uq_vehicle_config
  ON vehicle_configurations (trim_id, engine_configuration_id, transmission_id, drivetrain_id, body_style)
  NULLS NOT DISTINCT
  WHERE lifecycle = 'active';

COMMENT ON INDEX uq_vehicle_config IS
  'One active configuration per (trim, engine configuration, transmission, drivetrain, body). NULLS NOT DISTINCT: two rows that both state no body are the same configuration. Partial on lifecycle so a superseded row never holds the key against its replacement (0057, replacing 0047''s four-column key).';

COMMENT ON COLUMN vehicle_configurations.body_style IS
  'The body the source states for this configuration (four-door, Sedan, Sportback). NULL when the source states none; never inferred from the model.';

-- D. an old id keeps resolving
CREATE TABLE catalog_aliases (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  old_kind text NOT NULL CHECK (old_kind IN ('configuration', 'trim', 'production_year', 'generation')),
  old_id uuid NOT NULL,
  new_kind text CHECK (new_kind IN ('configuration', 'trim', 'production_year', 'generation')),
  new_id uuid,
  reason text NOT NULL CHECK (btrim(reason) <> ''),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT ck_catalog_aliases_target CHECK ((new_kind IS NULL) = (new_id IS NULL)),
  CONSTRAINT uq_catalog_aliases_old UNIQUE (old_kind, old_id)
);

COMMENT ON TABLE catalog_aliases IS
  'Where a retired catalogue row now points. A NULL new_kind means no single successor: the reader is sent to the model-year page.';
COMMENT ON COLUMN catalog_aliases.created_by IS
  'Who recorded the move. Required, because a redirect with no author cannot be questioned later.';

-- D2. where an alias points, decided by the shape of the category it points at
--
-- The owner's rule: an old configuration is aliased to the category only when that
-- category holds exactly one active configuration. With two or more, the page it leads
-- to would be a choice nobody has made, so the alias goes to the model-year page (a NULL
-- target) instead. A function, not a convention, because the importer is what writes
-- these rows and a rule only a document carries is a rule nothing enforces.
CREATE FUNCTION record_split_alias(p_old_configuration uuid, p_new_trim uuid, p_actor text)
RETURNS text
LANGUAGE plpgsql AS $$
DECLARE
  active_configurations integer;
BEGIN
  IF btrim(coalesce(p_actor, '')) = '' THEN
    RAISE EXCEPTION 'record_split_alias needs the actor who recorded the move'
      USING ERRCODE = 'check_violation';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM trims WHERE id = p_new_trim) THEN
    RAISE EXCEPTION 'record_split_alias: no category %, so there is nothing to point at', p_new_trim
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*) INTO active_configurations
    FROM vehicle_configurations
   WHERE trim_id = p_new_trim AND lifecycle = 'active';

  IF active_configurations = 1 THEN
    INSERT INTO catalog_aliases (old_kind, old_id, new_kind, new_id, reason, created_by)
    VALUES ('configuration', p_old_configuration, 'trim', p_new_trim,
            'split into a named category that holds exactly one active configuration', p_actor);
    RETURN 'trim';
  END IF;

  INSERT INTO catalog_aliases (old_kind, old_id, new_kind, new_id, reason, created_by)
  VALUES ('configuration', p_old_configuration, NULL, NULL,
          format('split into a named category that holds %s active configurations, so the reader goes to the model year', active_configurations),
          p_actor);
  RETURN 'production_year';
END $$;

COMMENT ON FUNCTION record_split_alias(uuid, uuid, text) IS
  'Records where a split configuration now points: the category when it holds exactly one active configuration, the model-year page otherwise (0057).';

-- E. a generation states how it was derived
CREATE TYPE generation_derivation AS ENUM
  ('manufacturer', 'derived_parts_catalog', 'derived_tertiary', 'fabricated', 'unknown');

ALTER TABLE generations
  ADD COLUMN derivation generation_derivation NOT NULL DEFAULT 'unknown',
  ADD COLUMN derivation_source text,
  ADD COLUMN replacement_status text NOT NULL DEFAULT 'none';

ALTER TABLE generations
  ADD CONSTRAINT ck_generations_replacement_status
  CHECK (replacement_status IN ('none', 'queued', 'replaced'));

COMMENT ON COLUMN generations.derivation IS
  'How this generation came to exist. unknown is the honest default: no row is asserted as manufacturer until a manufacturer document is recorded.';
COMMENT ON COLUMN generations.replacement_status IS
  'queued: waiting for a manufacturer document. replaced: a manufacturer document now backs it.';

-- Down Migration
-- ---------------------------------------------------------------------------
-- THIS REFUSES RATHER THAN DELETES. Everything 0057 adds either carries data or
-- carries the record of where a retired row went, and dropping it loses that.
-- The rollback therefore stops and names the counts; it does not export them,
-- because a file written by a rollback is read by nothing and looks like a backup
-- without being one. Deciding what to do with the rows is the owner's call, and
-- that decision is the precondition for the reversal.
-- ---------------------------------------------------------------------------
-- ACCESS EXCLUSIVE first: the counts below decide whether the drop may run, and a write
-- that commits between a count and the drop would be dropped with the column.
LOCK TABLE trims, vehicle_configurations, catalog_aliases, generations IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
  multi_config integer;
  sourced_trim integer;
  retired_trim integer;
  aliases integer;
  derived_gen integer;
  bodied_config integer;
  retired_config integer;
BEGIN
  SELECT count(*) INTO multi_config FROM (
    SELECT trim_id FROM vehicle_configurations GROUP BY trim_id HAVING count(*) > 1
  ) s;

  SELECT count(*) INTO sourced_trim FROM trims
   WHERE source_id IS NOT NULL OR source_url IS NOT NULL OR retrieved_at IS NOT NULL
      OR source_system IS NOT NULL OR source_record_id IS NOT NULL;

  SELECT count(*) INTO retired_trim FROM trims WHERE lifecycle <> 'active';

  SELECT count(*) INTO aliases FROM catalog_aliases;

  SELECT count(*) INTO derived_gen FROM generations
   WHERE derivation <> 'unknown' OR derivation_source IS NOT NULL OR replacement_status <> 'none';

  SELECT count(*) INTO bodied_config FROM vehicle_configurations WHERE body_style IS NOT NULL;

  SELECT count(*) INTO retired_config FROM vehicle_configurations WHERE lifecycle <> 'active';

  IF multi_config + sourced_trim + retired_trim + aliases + derived_gen + bodied_config + retired_config > 0 THEN
    RAISE EXCEPTION
      '0057 cannot be reversed while it holds data: % trim(s) with more than one configuration, % trim(s) carrying a source, % retired trim(s), % alias row(s), % generation(s) with a derivation, % configuration(s) with a body, % retired configuration(s). Decide those rows first; this migration will not delete them',
      multi_config, sourced_trim, retired_trim, aliases, derived_gen, bodied_config, retired_config
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

DROP TABLE catalog_aliases;

DROP INDEX ix_vcfg_lifecycle;

-- both indexes go before the columns they read, or dropping the column takes them along
DROP INDEX uq_vehicle_config;
DROP INDEX uq_vehicle_config_source_record;
ALTER TABLE vehicle_configurations
  DROP COLUMN body_style,
  DROP COLUMN lifecycle;

-- restore 0047's configuration key exactly, before 0008's per-trim index returns
CREATE UNIQUE INDEX uq_vehicle_config
  ON vehicle_configurations (trim_id, engine_configuration_id, transmission_id, drivetrain_id)
  NULLS NOT DISTINCT;

COMMENT ON INDEX uq_vehicle_config IS
  'One configuration per (trim, engine configuration, transmission, drivetrain). NULLS NOT DISTINCT because 0047 made the last three nullable: two rows that both state no transmission are the same configuration.';

-- restore 0045's record key exactly
CREATE UNIQUE INDEX uq_vehicle_config_source_record
  ON vehicle_configurations (source_system, source_record_id)
  WHERE source_system IS NOT NULL AND source_record_id IS NOT NULL;
COMMENT ON INDEX uq_vehicle_config_source_record IS
  'One row per source record. Partial, so rows with no record behind them are allowed (0045).';

DROP FUNCTION record_split_alias(uuid, uuid, text);

-- restore 0001's and 0044's name keys exactly, comments included
DROP INDEX uq_trim_name_null;
CREATE UNIQUE INDEX uq_trim_name_null ON trims (production_year_id) WHERE name IS NULL;
COMMENT ON INDEX uq_trim_name_null IS
  'One unnamed trim per production year. uq_trim_name cannot express this because two NULLs are not equal (0044, import fix §5).';

DROP INDEX uq_trim_name;
CREATE UNIQUE INDEX uq_trim_name ON trims (production_year_id, name);

DROP INDEX ix_trims_lifecycle;
DROP INDEX uq_trim_source_record;
ALTER TABLE trims
  DROP CONSTRAINT trims_source_id_fkey,
  DROP COLUMN lifecycle,
  DROP COLUMN source_record_id,
  DROP COLUMN source_system,
  DROP COLUMN retrieved_at,
  DROP COLUMN source_url,
  DROP COLUMN source_id;

ALTER TABLE generations
  DROP CONSTRAINT ck_generations_replacement_status,
  DROP COLUMN replacement_status,
  DROP COLUMN derivation_source,
  DROP COLUMN derivation;

CREATE UNIQUE INDEX uq_vehicle_config_per_trim ON vehicle_configurations (trim_id);

COMMENT ON INDEX uq_vehicle_config_per_trim IS
  'One configuration per car row (brand, model, trim, market, model year). Two trims may share a spec block; the same car row twice is refused.';

DROP TYPE config_lifecycle;
DROP TYPE trim_lifecycle;
DROP TYPE generation_derivation;
