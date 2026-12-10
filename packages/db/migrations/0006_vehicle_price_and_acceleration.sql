-- Up Migration
-- ---------------------------------------------------------------------------
-- The catalogue card prints a price and a 0-100 km/h time. Both figures are in
-- the source dataset the importer reads, and neither had a column, so the API
-- could not return them and the card was reading a file instead of the database.
--
-- Four nullable columns on the configuration, because that is the level the
-- figures belong to: a price is a trim's price in a market, and the sprint time
-- is the same configuration's. Nullable on purpose. Nothing is backfilled and
-- no default is invented: a configuration whose record does not carry a figure
-- keeps NULL, and the client draws nothing rather than a zero.
--
-- price_type names what the amount means. 'price_on_request' carries no amount
-- at all, which is why the amount is not constrained when the type says so.
-- ---------------------------------------------------------------------------
ALTER TABLE vehicle_configurations
  ADD COLUMN price_amount numeric(12, 2),
  ADD COLUMN price_currency char(3),
  ADD COLUMN price_type text,
  ADD COLUMN acceleration_0_100_s numeric(4, 2);

ALTER TABLE vehicle_configurations
  ADD CONSTRAINT vehicle_configurations_price_type_check
  CHECK (
    price_type IS NULL
    OR price_type IN ('starting_price', 'list_price', 'price_on_request')
  );

-- A price is an amount, a currency and a meaning, or it is nothing. Half a price
-- is not a price the card can print, so the database refuses it.
ALTER TABLE vehicle_configurations
  ADD CONSTRAINT vehicle_configurations_price_complete_check
  CHECK (
    (price_type IS NULL AND price_amount IS NULL AND price_currency IS NULL)
    OR (price_type = 'price_on_request' AND price_amount IS NULL)
    OR (
      price_type IN ('starting_price', 'list_price')
      AND price_amount IS NOT NULL
      AND price_amount >= 0
      AND price_currency IS NOT NULL
    )
  );

-- A sprint time is a positive number of seconds, or nothing.
ALTER TABLE vehicle_configurations
  ADD CONSTRAINT vehicle_configurations_acceleration_check
  CHECK (acceleration_0_100_s IS NULL OR acceleration_0_100_s > 0);

COMMENT ON COLUMN vehicle_configurations.price_amount IS
  'The figure the source record states, in price_currency. NULL means the record states none.';
COMMENT ON COLUMN vehicle_configurations.price_type IS
  'starting_price | list_price | price_on_request. NULL means the record does not classify a price.';
COMMENT ON COLUMN vehicle_configurations.acceleration_0_100_s IS
  'Seconds, 0-100 km/h, as the source record states it. NULL means the record states none.';

-- Down Migration
-- Removes exactly what the up migration added, in the reverse order. Nothing
-- else in the schema is touched, so a database that ran up then down is back to
-- the shape it had before.
ALTER TABLE vehicle_configurations
  DROP CONSTRAINT IF EXISTS vehicle_configurations_acceleration_check;

ALTER TABLE vehicle_configurations
  DROP CONSTRAINT IF EXISTS vehicle_configurations_price_complete_check;

ALTER TABLE vehicle_configurations
  DROP CONSTRAINT IF EXISTS vehicle_configurations_price_type_check;

ALTER TABLE vehicle_configurations
  DROP COLUMN IF EXISTS acceleration_0_100_s,
  DROP COLUMN IF EXISTS price_type,
  DROP COLUMN IF EXISTS price_currency,
  DROP COLUMN IF EXISTS price_amount;
