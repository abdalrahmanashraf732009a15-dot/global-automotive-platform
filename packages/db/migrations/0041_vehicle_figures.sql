-- Up Migration
-- 0041 — the figures the catalogue carried and the import dropped (order 062, WP50 fix)
--
-- The site used to print seats, doors and top speed from the committed snapshot. The importer
-- (packages/db/scripts/import-cars-pass.mjs) never wrote them, so the moment every page moved onto
-- the database those three figures disappeared from the product: 144 of the 152 records carry
-- seats, 125 carry doors and 120 carry a top speed. That is data loss, and the answer is to hold
-- them, not to print "not published" over a value the project already has.
--
-- The columns go on `vehicle_configurations`, beside `acceleration_0_100_s` and the price, because
-- that is the row a car's figures hang off; `source_id` on the same row is the document the figures
-- were read from, the same way `engine_configurations.power_hp` names its source. `segment` needs
-- no column: `vehicle_models.segment` has existed since 0001 and has always been NULL, and 0041's
-- import fills it from the same record.
--
-- A figure the record does not state stays NULL and the page says so per field; nothing here
-- defaults a value.

ALTER TABLE vehicle_configurations
  ADD COLUMN IF NOT EXISTS seats smallint,
  ADD COLUMN IF NOT EXISTS doors smallint,
  ADD COLUMN IF NOT EXISTS top_speed_kmh smallint;

ALTER TABLE vehicle_configurations
  ADD CONSTRAINT ck_vehicle_configurations_seats
    CHECK (seats IS NULL OR (seats >= 1 AND seats <= 9)),
  ADD CONSTRAINT ck_vehicle_configurations_doors
    CHECK (doors IS NULL OR (doors >= 1 AND doors <= 6)),
  ADD CONSTRAINT ck_vehicle_configurations_top_speed
    CHECK (top_speed_kmh IS NULL OR (top_speed_kmh >= 30 AND top_speed_kmh <= 500));

COMMENT ON COLUMN vehicle_configurations.seats IS
  'Seats the record states. NULL means the record states none, never "five by default" (0041).';
COMMENT ON COLUMN vehicle_configurations.doors IS
  'Doors the record states. NULL means the record states none (0041).';
COMMENT ON COLUMN vehicle_configurations.top_speed_kmh IS
  'Top speed in km/h as the source states it. NULL means the record states none (0041).';

-- Down Migration
ALTER TABLE vehicle_configurations
  DROP CONSTRAINT IF EXISTS ck_vehicle_configurations_top_speed,
  DROP CONSTRAINT IF EXISTS ck_vehicle_configurations_doors,
  DROP CONSTRAINT IF EXISTS ck_vehicle_configurations_seats;

ALTER TABLE vehicle_configurations
  DROP COLUMN IF EXISTS top_speed_kmh,
  DROP COLUMN IF EXISTS doors,
  DROP COLUMN IF EXISTS seats;
