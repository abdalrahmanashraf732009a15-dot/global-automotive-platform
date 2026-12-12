-- Up Migration
-- ---------------------------------------------------------------------------
-- Indexes for the two correlated lookups the public catalogue runs per row.
--
-- `GET /vehicles` and `GET /vehicles/:id` ask the same question for every row:
--   * is there a published picture for this production year (or trim) whose
--     licence is approved, and which one is the primary?
--   * is there a published 3D model for this generation (or trim) with an
--     approved licence?
-- Both are answered by `vehicle_images` and `vehicle_3d_models`, and neither
-- table had an index on the columns those predicates filter on, so each row of
-- the page meant a scan of the whole table. This adds exactly those indexes and
-- nothing else: no column, constraint, trigger or row changes, so the content
-- level rule, the licence gate and the picture policy are untouched.
--
-- Partial indexes on `status = 'published'` because the published rows are the
-- ones both queries look for; a draft row is never served.
-- ---------------------------------------------------------------------------

-- The picture lookup: filtered by production year and status, optionally narrowed
-- to a trim, and ordered by is_primary, sort_order, created_at to pick one row.
CREATE INDEX ix_vehicle_images_py_published
  ON vehicle_images (production_year_id, is_primary DESC, sort_order, created_at)
  WHERE status = 'published';

-- The same lookup when the picture is attached to a trim rather than the year.
CREATE INDEX ix_vehicle_images_trim_published
  ON vehicle_images (trim_id)
  WHERE status = 'published' AND trim_id IS NOT NULL;

-- The 3D model lookup, by generation (generation-wide rows) and by trim.
CREATE INDEX ix_vehicle_3d_models_generation_published
  ON vehicle_3d_models (generation_id)
  WHERE status = 'published';

CREATE INDEX ix_vehicle_3d_models_trim_published
  ON vehicle_3d_models (trim_id)
  WHERE status = 'published' AND trim_id IS NOT NULL;

-- The `?year=` filter, which reads production_years.model_year with no other
-- leading column available on that table.
CREATE INDEX ix_production_years_model_year ON production_years (model_year);

-- Down Migration
DROP INDEX IF EXISTS ix_production_years_model_year;
DROP INDEX IF EXISTS ix_vehicle_3d_models_trim_published;
DROP INDEX IF EXISTS ix_vehicle_3d_models_generation_published;
DROP INDEX IF EXISTS ix_vehicle_images_trim_published;
DROP INDEX IF EXISTS ix_vehicle_images_py_published;
