-- Up Migration
-- ---------------------------------------------------------------------------
-- 0046 — a model slug is unique inside its brand, not across the catalogue (§6)
--
-- Why: `vehicle_models.slug` carried a table-level UNIQUE, so a model name could
-- exist once in the whole catalogue. Two brands sell a Duster (Renault, Dacia) and
-- two sell a Leon (Seat, Cupra); the importer's `ON CONFLICT (slug) DO NOTHING`
-- then handed the second brand the first brand's row, and the car was filed under
-- the wrong brand with nothing recording that it had happened.
--
-- What: replace the global unique with a unique over (brand_id, slug). The slug
-- stays NOT NULL and stays in the search index (`ix_search_vehicle_models_doc`,
-- 0011); what changes is only what it is unique within. `uq_model_name`
-- (brand_id, name) already stated the same rule for the name.
--
-- Pre-check: the old rule was stronger, so no (brand_id, slug) pair can be a
-- duplicate today. It is checked anyway, because a migration should state the fact
-- it relies on instead of assuming it.
--
-- Rollback: restoring the global unique fails if two brands now share a slug,
-- which is exactly what this migration allows. The down migration names those
-- slugs and refuses; it never deletes a row to make itself fit.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  dupes int;
BEGIN
  SELECT count(*) INTO dupes
    FROM (SELECT brand_id, slug FROM vehicle_models GROUP BY 1, 2 HAVING count(*) > 1) d;
  IF dupes > 0 THEN
    RAISE EXCEPTION '0046 refuses to apply: % (brand_id, slug) pair(s) already repeat', dupes;
  END IF;
END $$;

ALTER TABLE vehicle_models DROP CONSTRAINT IF EXISTS vehicle_models_slug_key;

ALTER TABLE vehicle_models
  ADD CONSTRAINT uq_model_slug_per_brand UNIQUE (brand_id, slug);

COMMENT ON CONSTRAINT uq_model_slug_per_brand ON vehicle_models IS
  'A model slug is unique inside its brand: Renault and Dacia both sell a Duster (0046, import fix §6).';

-- Down Migration
DO $$
DECLARE
  dupes text;
BEGIN
  SELECT string_agg(format('%s under %s brands', slug, n), '; ')
    INTO dupes
    FROM (SELECT slug, count(DISTINCT brand_id) AS n
            FROM vehicle_models GROUP BY slug HAVING count(DISTINCT brand_id) > 1) d;
  IF dupes IS NOT NULL THEN
    RAISE EXCEPTION
      'cannot restore the global unique slug: % now exist under more than one brand. Merge or rename them first; this migration will not delete rows to fit.',
      dupes;
  END IF;
END $$;

ALTER TABLE vehicle_models DROP CONSTRAINT IF EXISTS uq_model_slug_per_brand;

ALTER TABLE vehicle_models
  ADD CONSTRAINT vehicle_models_slug_key UNIQUE (slug);
