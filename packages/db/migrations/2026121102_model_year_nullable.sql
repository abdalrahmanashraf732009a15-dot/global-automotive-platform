-- Up Migration
-- ---------------------------------------------------------------------------
-- A published model year is not always known, and an absent year is a lawful
-- state, not a reason to drop the car from the catalogue. `production_years`
-- carried model_year NOT NULL, so the importer had to exclude 21 of the 111
-- catalogue records for exactly that reason, and with them 19 of the 21 prices.
--
-- Two columns relax, because a generation built from a record without a year
-- also has no start year to state:
--   production_years.model_year   NOT NULL -> NULL
--   generations.start_year        NOT NULL -> NULL
--   trims.name                    NOT NULL -> NULL
-- A record that names no trim is the same kind of absence: four catalogue rows
-- state no trim at all, and a missing name is not a reason to lose the car.
--
-- The unique key on (generation_id, market_id, model_year) is rebuilt over
-- coalesce(model_year, 0) so a generation still has at most one year-unknown row
-- per market: in a plain unique index two NULLs are distinct and a second
-- unknown row would slip through. 0 is outside the plausible-year check below,
-- so no real year can collide with it.
--
-- Nothing is backfilled, no default is invented, and no existing row is touched.
-- ---------------------------------------------------------------------------
ALTER TABLE production_years ALTER COLUMN model_year DROP NOT NULL;
ALTER TABLE generations ALTER COLUMN start_year DROP NOT NULL;
ALTER TABLE trims ALTER COLUMN name DROP NOT NULL;

DROP INDEX IF EXISTS uq_production_year;
CREATE UNIQUE INDEX uq_production_year
  ON production_years (generation_id, market_id, coalesce(model_year, 0));

-- A year, when stated, is a plausible one. The rule forbids inventing a year; it
-- should also refuse an implausible one that reached the table by accident.
ALTER TABLE production_years
  ADD CONSTRAINT production_years_model_year_check
  CHECK (model_year IS NULL OR (model_year BETWEEN 1900 AND 2100));

ALTER TABLE generations
  ADD CONSTRAINT generations_start_year_check
  CHECK (start_year IS NULL OR (start_year BETWEEN 1900 AND 2100));

COMMENT ON COLUMN production_years.model_year IS
  'The model year the record publishes. NULL means the record states none; the car is still catalogue-eligible.';
COMMENT ON COLUMN trims.name IS
  'The trim name the record publishes. NULL means the record names none; the car is still catalogue-eligible.';
COMMENT ON COLUMN generations.start_year IS
  'First model year of the generation, when the record states one. NULL means it does not.';

-- Down Migration
-- Restores NOT NULL, which only succeeds on a table where every row states a
-- year. A database holding a year-unknown row refuses the down migration instead
-- of silently deleting the row: that refusal is the correct answer.
ALTER TABLE production_years DROP CONSTRAINT IF EXISTS production_years_model_year_check;
ALTER TABLE generations DROP CONSTRAINT IF EXISTS generations_start_year_check;

DROP INDEX IF EXISTS uq_production_year;
CREATE UNIQUE INDEX uq_production_year ON production_years (generation_id, market_id, model_year);

ALTER TABLE production_years ALTER COLUMN model_year SET NOT NULL;
ALTER TABLE generations ALTER COLUMN start_year SET NOT NULL;
ALTER TABLE trims ALTER COLUMN name SET NOT NULL;
