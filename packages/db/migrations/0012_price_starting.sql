-- Up Migration
-- ---------------------------------------------------------------------------
-- 0012: a price row says whether the figure is a floor or that grade's price.
--
-- The catalogue stores a price per configuration, market and price_kind, where price_kind
-- answers a different question: whose figure is it ('official' from the brand's own page, or
-- 'dealer' from a distributor). Nothing in the row could say that a manufacturer printed
-- "Starting Price" instead of the price of that grade, and for the eight rows that do, the
-- stored amount_min equals amount_max, which is exactly what a firm price looks like. A
-- reader of the data, or a card rendering it, could not tell a floor from a price.
--
-- The smallest honest fix is a flag, not a new price_kind value: the authority of the figure
-- (official/dealer) and its firmness (starting/firm) are two independent facts, and folding
-- them into one enum would lose one of the two. The flag is derived from the printed line the
-- dataset already stores beside the number ("Starting Price ; SAR89,599", "Starting from ;
-- EGP 1,050,000"), so nothing is guessed and no evidence is discarded.
--
-- Default false is deliberate: an existing row keeps its current meaning, which is a price
-- with no "from" wording on the page it came from. The importer sets the flag on every run,
-- so a re-import corrects it rather than leaving a stale value behind.
-- ---------------------------------------------------------------------------

ALTER TABLE "vehicle_prices" ADD COLUMN IF NOT EXISTS "is_starting" boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN "vehicle_prices"."is_starting" IS
  'true when the source printed a starting price ("Starting Price", "Starting from", يبدأ من) for this grade, so amount_min is a floor and not the price of the grade';

-- Down Migration
ALTER TABLE "vehicle_prices" DROP COLUMN IF EXISTS "is_starting";
