-- Up Migration
-- ---------------------------------------------------------------------------
-- 0030 - a fitment can name an Egyptian model (M2 WP61; order 060 Part G,
--        order 066 Part 3).
--
-- What: `compatibility_records` gains `vehicle_model_id`, the scope check is
--   widened to count it, and a partial unique index keeps one fitment one row.
-- Why:  a fitment record can currently name a generation, a production year, a
--   trim or a vehicle configuration. The Egyptian catalogue (WP58) is none of
--   those: it is a list of models in `vehicle_models`, one row per model a
--   brand sells in Egypt, and there is no generation or trim under it. Without
--   this column a part cannot be claimed to fit an Egyptian model at all, so
--   WP61 has nowhere to write the fitments its order asks for.
-- Dependencies: 0001 (`compatibility_records`, `vehicle_models`,
--   `ck_compat_exactly_one_scope`), 0028 (`ck_compat_provenance`, the scope
--   indexes this mirrors), 0005 and 0010 (the verified-fields rule and audit
--   trigger, which are unchanged).
--
-- Number: 0030 is reserved for this package by order 060 Part G. 0029 is the
-- images package (WP59, order 058) and 0031 is WP58's vehicle-model provenance,
-- so this file takes the number the order gave it and nothing else.
--
-- Why the scope check is replaced rather than relaxed. A fitment names exactly
-- one vehicle scope; adding a fifth column without counting it would let a row
-- name an Egyptian model and a generation at once, and nothing would say which
-- one the fitment is about. The replacement keeps the "exactly one" rule and
-- adds the new column to it.
--
-- Why the new column is nullable and the index partial. Existing rows name one
-- of the four original scopes and stay valid; only a row that claims an
-- Egyptian model uses the new column, and PostgreSQL treats NULLs as distinct,
-- so the unique index has to be partial to catch a duplicate.
-- ---------------------------------------------------------------------------

ALTER TABLE compatibility_records
  ADD COLUMN vehicle_model_id uuid;

COMMENT ON COLUMN compatibility_records.vehicle_model_id IS
  'The Egyptian-catalogue model (WP58, `vehicle_models`) this fitment is about. Set only when the claim is at model level; a generation, production year, trim or configuration claim leaves it null.';

ALTER TABLE compatibility_records
  ADD CONSTRAINT fk_compat_vehicle_model
  FOREIGN KEY (vehicle_model_id) REFERENCES vehicle_models (id);

ALTER TABLE compatibility_records DROP CONSTRAINT ck_compat_exactly_one_scope;
ALTER TABLE compatibility_records ADD CONSTRAINT ck_compat_exactly_one_scope
  CHECK ((generation_id IS NOT NULL)::int + (production_year_id IS NOT NULL)::int
       + (trim_id IS NOT NULL)::int + (vehicle_configuration_id IS NOT NULL)::int
       + (vehicle_model_id IS NOT NULL)::int = 1);

CREATE UNIQUE INDEX uq_compat_product_vehicle_model
  ON compatibility_records (product_id, vehicle_model_id) WHERE vehicle_model_id IS NOT NULL;

-- Down Migration
DROP INDEX IF EXISTS uq_compat_product_vehicle_model;
ALTER TABLE compatibility_records DROP CONSTRAINT IF EXISTS ck_compat_exactly_one_scope;
ALTER TABLE compatibility_records ADD CONSTRAINT ck_compat_exactly_one_scope
  CHECK ((generation_id IS NOT NULL)::int + (production_year_id IS NOT NULL)::int
       + (trim_id IS NOT NULL)::int + (vehicle_configuration_id IS NOT NULL)::int = 1);
ALTER TABLE compatibility_records DROP CONSTRAINT IF EXISTS fk_compat_vehicle_model;
ALTER TABLE compatibility_records DROP COLUMN IF EXISTS vehicle_model_id;
