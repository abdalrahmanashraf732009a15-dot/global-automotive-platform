-- Up Migration
-- ---------------------------------------------------------------------------
-- 0015: the brand and model name as the manufacturer's own Arabic page prints it.
--
-- The Arabic interface could not find a car by its Arabic name: the catalogue held only the
-- Latin name the English page prints, so a search for كورولا matched nothing. These columns
-- hold the name the Arabic page itself prints, taken from that page, with its URL, read date
-- and the printed line kept on the dataset row that carried it. Where a manufacturer's Arabic
-- page does not print a name, the column stays NULL: nothing here is transliterated or guessed.
-- ---------------------------------------------------------------------------

ALTER TABLE "brands" ADD COLUMN "name_ar" text;
ALTER TABLE "vehicle_models" ADD COLUMN "name_ar" text;

-- Down Migration
-- ---------------------------------------------------------------------------

ALTER TABLE "vehicle_models" DROP COLUMN IF EXISTS "name_ar";
ALTER TABLE "brands" DROP COLUMN IF EXISTS "name_ar";
