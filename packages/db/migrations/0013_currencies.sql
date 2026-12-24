-- Up Migration
-- ---------------------------------------------------------------------------
-- 0013 - multi-currency (M2 WP14; order 012 Part B, plan approved by order 016).
--
-- Two tables. `currencies` is the closed set of currencies the catalogue prices
-- in. `exchange_rates` is an append-only history of quotes: a rate is never
-- updated in place, a new row is inserted with its own fetched_at, so "what did
-- this price convert to on that day" stays answerable. The unique key
-- (base_code, quote_code, fetched_at) refuses the same quote recorded twice at
-- the same instant, and the index serves the only read the API makes: the newest
-- rate for one pair.
--
-- Where the seeded rates come from. Each is the provider's own published mid
-- rate, read 2026-12-14T00:02:31Z from
-- https://open.er-api.com/v6/latest/<base> (provider: exchangerate-api.com).
-- Every pair below was read from the response for its own base currency; none is
-- hand-derived from another row in this table. They are a starting point, not a
-- live feed: source and fetched_at travel with every row, and
-- CurrencyService.updateRate() appends a newer quote rather than rewriting one.
--
-- Ten pairs: every ordered pair among the five currencies, minus the four
-- self-pairs and the four that would duplicate an inverse already present.
--   EGP -> SAR, AED, USD, EUR
--   SAR -> AED, USD, EUR
--   AED -> USD, EUR
--   USD -> EUR
--
-- The foreign key on vehicle_configurations.price_currency is added only after
-- the existing column has been checked: a code the table does not know would
-- make the constraint unaddable, and the migration refuses with the offending
-- values named rather than inventing a currency row for them.
--
-- Measured before writing this file, on the schema as it stands at 0012:
--   vehicle_configurations.price_currency is char(3), nullable (0006).
--   10 exchange rates: the largest rate is 0.979333 (SAR -> AED), the smallest
--   0.017086 (EGP -> EUR), so numeric(15, 6) holds all of them exactly. (An earlier
--   draft of this comment said 3.750000 for USD -> SAR: that is a rate this table
--   does not hold, and the seeded set never contains it. The numbers above are read
--   from the INSERT below.)
-- ---------------------------------------------------------------------------

CREATE TABLE currencies (
  code varchar(3) PRIMARY KEY CHECK (code ~ '^[A-Z]{3}$'),
  name_en varchar(100) NOT NULL,
  name_ar varchar(100) NOT NULL,
  symbol varchar(10) NOT NULL,
  decimal_places integer NOT NULL DEFAULT 2 CHECK (decimal_places BETWEEN 0 AND 4)
);

COMMENT ON TABLE currencies IS
  'The currencies the catalogue prices in. Five rows, seeded here; a new market adds a row.';
COMMENT ON COLUMN currencies.decimal_places IS
  'Digits after the decimal point for this currency, for formatting and for rounding a conversion.';

INSERT INTO currencies (code, name_en, name_ar, symbol, decimal_places) VALUES
  ('EGP', 'Egyptian Pound', 'جنيه مصري', 'ج.م', 2),
  ('SAR', 'Saudi Riyal', 'ريال سعودي', 'ر.س', 2),
  ('AED', 'UAE Dirham', 'درهم إماراتي', 'د.إ', 2),
  ('USD', 'US Dollar', 'دولار أمريكي', '$', 2),
  ('EUR', 'Euro', 'يورو', '€', 2);

CREATE TABLE exchange_rates (
  id bigserial PRIMARY KEY,
  base_code varchar(3) NOT NULL REFERENCES currencies(code),
  quote_code varchar(3) NOT NULL REFERENCES currencies(code),
  rate numeric(15, 6) NOT NULL CHECK (rate > 0),
  fetched_at timestamptz NOT NULL DEFAULT now(),
  source varchar(50) NOT NULL DEFAULT 'manual',
  UNIQUE (base_code, quote_code, fetched_at),
  -- A rate from a currency to itself is 1 by definition and is never stored: the
  -- service answers that case without reading this table.
  CONSTRAINT exchange_rates_pair_differs CHECK (base_code <> quote_code)
);

COMMENT ON TABLE exchange_rates IS
  'Append-only quote history. One row per (base, quote, fetched_at); the newest fetched_at wins.';
COMMENT ON COLUMN exchange_rates.rate IS
  'Units of quote_code per one unit of base_code, as the source published it. Never derived in SQL.';
COMMENT ON COLUMN exchange_rates.source IS
  'Where the quote came from, e.g. open.er-api.com. manual means a person entered it.';

CREATE INDEX idx_exchange_latest ON exchange_rates (base_code, quote_code, fetched_at DESC);

INSERT INTO exchange_rates (base_code, quote_code, rate, fetched_at, source) VALUES
  ('EGP', 'SAR', 0.069321, '2026-12-14T00:02:31Z', 'open.er-api.com'),
  ('EGP', 'AED', 0.067889, '2026-12-14T00:02:31Z', 'open.er-api.com'),
  ('EGP', 'USD', 0.018487, '2026-12-14T00:02:31Z', 'open.er-api.com'),
  ('EGP', 'EUR', 0.017086, '2026-12-14T00:02:31Z', 'open.er-api.com'),
  ('SAR', 'AED', 0.979333, '2026-12-14T00:02:31Z', 'open.er-api.com'),
  ('SAR', 'USD', 0.266667, '2026-12-14T00:02:31Z', 'open.er-api.com'),
  ('SAR', 'EUR', 0.247176, '2026-12-14T00:02:31Z', 'open.er-api.com'),
  ('AED', 'USD', 0.272294, '2026-12-14T00:02:31Z', 'open.er-api.com'),
  ('AED', 'EUR', 0.252392, '2026-12-14T00:02:31Z', 'open.er-api.com'),
  ('USD', 'EUR', 0.926923, '2026-12-14T00:02:31Z', 'open.er-api.com');

-- A price in a currency the table does not know cannot be converted and cannot
-- be shown beside a converted one, so the column becomes a foreign key. The
-- pre-check names what is in the way instead of failing with a bare FK error.
DO $$
DECLARE bad text;
BEGIN
  SELECT string_agg(DISTINCT price_currency, ', ' ORDER BY price_currency) INTO bad
  FROM vehicle_configurations
  WHERE price_currency IS NOT NULL
    AND price_currency NOT IN (SELECT code FROM currencies);

  IF bad IS NOT NULL THEN
    RAISE EXCEPTION 'vehicle_configurations.price_currency: % not in currencies; add the currency row (code, name_en, name_ar, symbol, decimal_places) with a source before this migration can apply', bad
      USING ERRCODE = 'foreign_key_violation';
  END IF;
END $$;

ALTER TABLE vehicle_configurations
  ADD CONSTRAINT fk_vc_currency FOREIGN KEY (price_currency) REFERENCES currencies(code);

-- Down Migration
-- The constraint on vehicle_configurations goes first: DROP TABLE currencies
-- alone would need CASCADE, and CASCADE would silently drop whatever else came
-- to depend on these tables. Named drops, in dependency order, no CASCADE.
ALTER TABLE vehicle_configurations DROP CONSTRAINT IF EXISTS fk_vc_currency;
DROP TABLE IF EXISTS exchange_rates;
DROP TABLE IF EXISTS currencies;
