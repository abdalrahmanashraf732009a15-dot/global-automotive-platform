-- Up Migration
-- ---------------------------------------------------------------------------
-- 0013: a row's identity is where it lives, not what it says.
--
-- Until now a configuration was identified by dataset_row_id, a sha256 of the file's values.
-- That makes the catalogue append-only: correct one value (a price, a typo, a unit) and the
-- hash changes, so the importer reads the corrected row as a different row, and the trim-name
-- guard refuses it as a collision. It happened on the four Corolla Egypt rows, whose price
-- shape was normalised on 2026-12-08 and had to be re-materialised with a manual delete of
-- four configurations and 136 specification rows before they could come back in.
--
-- A catalogue has to be correctable, so identity moves to the row's place in the tree: its
-- production year and its trim (kind and name). dataset_row_id stays as provenance: the
-- fingerprint of the values the row was last written from. Two rows with the same identity are
-- the same car; a second one in the same batch is refused by the importer with
-- duplicate_in_batch rather than silently overwriting the first.
--
-- One kind of row has no name to be identified by: a model-level row, from a page that printed
-- no per-trim table. Its identity is the powertrain triple that defines it (engine configuration,
-- transmission, drivetrain). Measured on the 108 configurations present when this migration was
-- written: 79 named trims, all unique on (production year, name), and 29 model-level rows, whose
-- triples are distinct too, so all 108 get a distinct identity on this rule and none needs the
-- fallback below. The fallback stays for a production year that holds more than one model-level
-- row with the same triple: there the triple cannot separate them and the identity keeps the
-- value fingerprint, which means a correction to such a row would read as a different row. No
-- row in the current catalogue is in that case.
--
-- What happens to the rows that already exist: the backfill writes the identity for all of
-- them from their own trim, no id is re-keyed, and no row is merged or deleted. Measured on
-- the imported catalogue before this migration: 108 configurations, 108 trims, 0 without a
-- dataset_row_id, and no trim holding more than one configuration, so the new unique index
-- cannot collide. After the backfill: 108 configurations, 108 distinct identities, 0 null.
--
-- The one thing this refuses that the old key allowed: two configurations on the same trim of
-- the same production year. The dataset cannot express that (a row is a trim name and its
-- values), and 0011's spec-block rule already refused the same-powertrain version of it, so
-- nothing in the catalogue is lost; a future car with two engines on one trim name needs its
-- own trim name, which is what the manufacturers' pages print anyway.
-- ---------------------------------------------------------------------------

ALTER TABLE "vehicle_configurations" ADD COLUMN IF NOT EXISTS "row_identity" text;

-- named trims: production year and name, the rule the owner set.
UPDATE "vehicle_configurations" vc
   SET "row_identity" = format('%s|named_trim|%s', t."production_year_id", t."name")
  FROM "trims" t
 WHERE t."id" = vc."trim_id"
   AND t."trim_kind" = 'named_trim'
   AND vc."row_identity" IS NULL;

-- model-level rows: a page that printed no per-trim table, so no powertrain either. Their
-- identity is the powertrain triple, which is empty for them; where a production year holds
-- more than one such row the triple cannot separate them and the fingerprint does. The
-- importer makes the same call by counting the model-level configurations already in the year.
UPDATE "vehicle_configurations" vc
   SET "row_identity" = CASE
         WHEN g."n" = 1
           THEN format('%s|model_level|%s|%s|%s', t."production_year_id",
                       coalesce(vc."engine_configuration_id"::text, ''),
                       coalesce(vc."transmission_id"::text, ''),
                       coalesce(vc."drivetrain_id"::text, ''))
         ELSE format('%s|model_level|%s|%s|%s|#%s', t."production_year_id",
                     coalesce(vc."engine_configuration_id"::text, ''),
                     coalesce(vc."transmission_id"::text, ''),
                     coalesce(vc."drivetrain_id"::text, ''), vc."dataset_row_id")
       END
  FROM "trims" t,
       (
         SELECT t2."production_year_id" AS py, vc2."engine_configuration_id" AS e,
                vc2."transmission_id" AS tr, vc2."drivetrain_id" AS d, count(*) AS n
           FROM "vehicle_configurations" vc2 JOIN "trims" t2 ON t2."id" = vc2."trim_id"
          WHERE t2."trim_kind" = 'model_level'
          GROUP BY 1, 2, 3, 4
       ) g
 WHERE t."id" = vc."trim_id"
   AND t."trim_kind" = 'model_level'
   AND vc."row_identity" IS NULL
   AND g."py" = t."production_year_id"
   AND g."e" IS NOT DISTINCT FROM vc."engine_configuration_id"
   AND g."tr" IS NOT DISTINCT FROM vc."transmission_id"
   AND g."d" IS NOT DISTINCT FROM vc."drivetrain_id";

ALTER TABLE "vehicle_configurations" ALTER COLUMN "row_identity" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_vcfg_row_identity"
    ON "vehicle_configurations" ("row_identity");

COMMENT ON COLUMN "vehicle_configurations"."row_identity" IS
  'where the row lives: production_year_id|trim_kind|trim name. Identity for imports; dataset_row_id is the fingerprint of the values it was last written from';

-- Down Migration
DROP INDEX IF EXISTS "uq_vcfg_row_identity";
ALTER TABLE "vehicle_configurations" DROP COLUMN IF EXISTS "row_identity";
