-- Up Migration
-- ---------------------------------------------------------------------------
-- 0053 — a generation records where it came from, and a row may stand without one
--
-- META-008 BR03 stops the importer inventing a generation for a row whose source
-- states none. Two things are needed for that to be storable and honest.
--
-- First, the day. 0052 put the source page on the generation (`source_url`); a
-- page alone does not say when it was read, and a range read in 2026 is not the
-- same claim as one read in 2021. `retrieved_at` sits beside the URL, the same
-- way `data_sources.retrieved_at` holds it for the rows registered there.
--
-- Second, the row that has no generation. Its model, market and model year are
-- sourced facts, and dropping the car because one field is missing throws the
-- rest of a documented record away. So `production_years.generation_id` relaxes
-- to NULL, the row states which state it is in (`generation_status`), and the
-- model link moves onto the row (`model_id`, backfilled from the generation each
-- existing row already points at) so a generation-less row keeps its model and
-- does not vanish from the catalogue.
--
-- The check makes the two statements agree: a row cannot claim a generation it
-- does not have, or hide one it does. The unique key on
-- (generation_id, market_id, model_year) cannot police rows whose generation is
-- NULL — in a plain unique index two NULLs are distinct — so a second partial
-- index holds at most one generation-less row per model, market and year. The
-- existing index is untouched.
--
-- Nothing is backfilled beyond `model_id`, which is read from a row that already
-- exists. No generation is invented, no default is asserted about the past.
-- ---------------------------------------------------------------------------
ALTER TABLE generations
  ADD COLUMN retrieved_at date;

COMMENT ON COLUMN generations.retrieved_at IS
  'The day the page in source_url was read. NULL means no source was recorded for this generation.';

ALTER TABLE production_years
  ADD COLUMN model_id uuid,
  ADD COLUMN generation_status varchar(16) NOT NULL DEFAULT 'sourced';

ALTER TABLE production_years
  ADD CONSTRAINT production_years_model_id_fkey FOREIGN KEY (model_id)
    REFERENCES vehicle_models (id) DEFERRABLE;

UPDATE production_years py
   SET model_id = g.model_id
  FROM generations g
 WHERE g.id = py.generation_id
   AND py.model_id IS NULL;

ALTER TABLE production_years ALTER COLUMN model_id SET NOT NULL;
ALTER TABLE production_years ALTER COLUMN generation_id DROP NOT NULL;

ALTER TABLE production_years
  ADD CONSTRAINT production_years_generation_status_check CHECK (
    (generation_status = 'sourced' AND generation_id IS NOT NULL)
    OR (generation_status = 'missing' AND generation_id IS NULL)
  );

CREATE UNIQUE INDEX uq_production_year_missing
  ON production_years (model_id, market_id, coalesce(model_year, 0))
  WHERE generation_id IS NULL;

COMMENT ON COLUMN production_years.model_id IS
  'The model this production year belongs to, stated by the row itself so a row with no generation still has one.';
COMMENT ON COLUMN production_years.generation_status IS
  'sourced: the row points at a generation the source stated. missing: the source stated none and the row is imported without one.';

-- Down Migration
-- ---------------------------------------------------------------------------
DROP INDEX IF EXISTS uq_production_year_missing;
ALTER TABLE production_years DROP CONSTRAINT IF EXISTS production_years_generation_status_check;
ALTER TABLE production_years DROP CONSTRAINT IF EXISTS production_years_model_id_fkey;
ALTER TABLE production_years ALTER COLUMN generation_id SET NOT NULL;
ALTER TABLE production_years
  DROP COLUMN IF EXISTS generation_status,
  DROP COLUMN IF EXISTS model_id;
ALTER TABLE generations DROP COLUMN IF EXISTS retrieved_at;
