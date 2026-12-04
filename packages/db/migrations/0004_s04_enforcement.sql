-- Up Migration
-- 0004: the Stage 04 enforcement layer for the seven product standards.
--
-- The reviewer's standards were, until now, rules in documents and habits in
-- components. This migration turns the four that can be expressed as data rules
-- into database gates, adds the storage the interior view and the A-B comparison
-- need, and seeds the wheel specification definitions the fitment gate requires.
--
--   Standard 1  assets_3d publish gate        -> nothing generic can be published
--                                                 as a real asset without licence,
--                                                 poly count and compression.
--   Standard 2  generation/year match gate    -> a build cannot point at a 3D model
--                                                 from a different generation or year.
--   Standard 3  camera_presets table          -> interior view presets have a home.
--               compare_builds()              -> the data shape for A-B comparison.
--   Standard 4  wheel spec definitions        -> diameter_in, width_in, bolt_pattern,
--                                                 offset_mm exist as product specs.
--               vehicle_slot_options gate     -> a product-backed option, and any
--                                                 wheel option, is only offerable with
--                                                 a verified compatibility record.
--
-- Every gate raises with a message that names the rule, so a failure in CI reads as
-- the rule that was broken rather than a bare constraint violation.

-- ---------------------------------------------------------------------------
-- Standard 1: an asset can only be published when it is a real, licensed asset.
-- poly_count lives on the parent vehicle_3d_models row, so the gate reads it there.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION assert_3d_asset_publishable() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  model_poly_count integer;
BEGIN
  IF NEW.status <> 'published' THEN
    RETURN NEW;
  END IF;

  IF NEW.license_id IS NULL THEN
    RAISE EXCEPTION 'standard 1: a published 3D asset needs license_id (asset %)', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.compression IS NULL THEN
    RAISE EXCEPTION 'standard 1: a published 3D asset needs compression (asset %)', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.vehicle_3d_model_id IS NULL THEN
    RAISE EXCEPTION 'standard 1: a published 3D asset must belong to a vehicle_3d_model (asset %)', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT poly_count INTO model_poly_count
  FROM vehicle_3d_models WHERE id = NEW.vehicle_3d_model_id;

  IF model_poly_count IS NULL THEN
    RAISE EXCEPTION 'standard 1: the 3D model % has no poly_count, so its asset % cannot be published',
      NEW.vehicle_3d_model_id, NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_assets_3d_publishable ON assets_3d;
CREATE TRIGGER trg_assets_3d_publishable
  BEFORE INSERT OR UPDATE OF status, license_id, compression, vehicle_3d_model_id ON assets_3d
  FOR EACH ROW EXECUTE FUNCTION assert_3d_asset_publishable();

-- The same rule from the other side: a model cannot be published while its own
-- licence or poly count is missing, even before any asset row is touched.
CREATE OR REPLACE FUNCTION assert_3d_model_publishable() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> 'published' THEN
    RETURN NEW;
  END IF;

  IF NEW.license_id IS NULL THEN
    RAISE EXCEPTION 'standard 1: a published 3D model needs license_id (model %)', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.poly_count IS NULL THEN
    RAISE EXCEPTION 'standard 1: a published 3D model needs poly_count (model %)', NEW.id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_vehicle_3d_models_publishable ON vehicle_3d_models;
CREATE TRIGGER trg_vehicle_3d_models_publishable
  BEFORE INSERT OR UPDATE OF status, license_id, poly_count ON vehicle_3d_models
  FOR EACH ROW EXECUTE FUNCTION assert_3d_model_publishable();

-- ---------------------------------------------------------------------------
-- Standard 2: the 3D model a build points at must belong to the same generation
-- as the configuration, and to the same production year when the model sets one.
-- The configuration reaches its generation through trim -> production_year.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION assert_build_model_matches_configuration() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  cfg_generation uuid;
  cfg_production_year uuid;
  model_generation uuid;
  model_production_year uuid;
BEGIN
  IF NEW.vehicle_3d_model_id IS NULL OR NEW.vehicle_configuration_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT py.generation_id, py.id
    INTO cfg_generation, cfg_production_year
  FROM vehicle_configurations c
  JOIN trims t ON t.id = c.trim_id
  JOIN production_years py ON py.id = t.production_year_id
  WHERE c.id = NEW.vehicle_configuration_id;

  SELECT m.generation_id, m.production_year_id
    INTO model_generation, model_production_year
  FROM vehicle_3d_models m
  WHERE m.id = NEW.vehicle_3d_model_id;

  IF cfg_generation IS NULL THEN
    RAISE EXCEPTION 'standard 2: configuration % has no generation through its trim', NEW.vehicle_configuration_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF model_generation IS DISTINCT FROM cfg_generation THEN
    RAISE EXCEPTION 'standard 2: 3D model % belongs to generation %, configuration % belongs to generation %',
      NEW.vehicle_3d_model_id, model_generation, NEW.vehicle_configuration_id, cfg_generation
      USING ERRCODE = 'check_violation';
  END IF;

  IF model_production_year IS NOT NULL AND model_production_year IS DISTINCT FROM cfg_production_year THEN
    RAISE EXCEPTION 'standard 2: 3D model % is pinned to production year %, configuration % is production year %',
      NEW.vehicle_3d_model_id, model_production_year, NEW.vehicle_configuration_id, cfg_production_year
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_saved_builds_model_generation ON saved_builds;
CREATE TRIGGER trg_saved_builds_model_generation
  BEFORE INSERT OR UPDATE OF vehicle_3d_model_id, vehicle_configuration_id ON saved_builds
  FOR EACH ROW EXECUTE FUNCTION assert_build_model_matches_configuration();

-- ---------------------------------------------------------------------------
-- Standard 4: wheel specification definitions, and the fitment gate.
-- These four are the numbers the standard names. They are seeded here so the gate
-- below can require them; a wheel product without them cannot be offered.
-- ---------------------------------------------------------------------------
INSERT INTO specification_definitions (scope, code, name, data_type, unit, category, sort_order)
VALUES
  ('product', 'diameter_in',  'Wheel diameter',      'number', 'in', 'wheels', 10),
  ('product', 'width_in',     'Wheel width',         'number', 'in', 'wheels', 20),
  ('product', 'bolt_pattern', 'Bolt pattern',        'text',   NULL, 'wheels', 30),
  ('product', 'offset_mm',    'Wheel offset (ET)',   'number', 'mm', 'wheels', 40)
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION assert_slot_option_fitment() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  opt_product uuid;
  opt_category_code text;
  prod_category_code text;
  is_wheel boolean;
  v_generation uuid;
  v_production_year uuid;
  matched integer;
  diameter numeric;
  width numeric;
  bolt_pattern text;
  offset_mm numeric;
BEGIN
  SELECT o.product_id, cc.code
    INTO opt_product, opt_category_code
  FROM customization_options o
  LEFT JOIN customization_categories cc ON cc.id = o.category_id
  WHERE o.id = NEW.option_id;

  IF opt_product IS NULL THEN
    RETURN NEW; -- a purely parametric option (paint, environment) has no fitment
  END IF;

  -- The vehicle this slot belongs to: a slot hangs off a 3D model, and the model
  -- carries the generation and, when it is year-specific, one production year.
  SELECT m.generation_id, m.production_year_id
    INTO v_generation, v_production_year
  FROM vehicle_customization_slots s
  JOIN vehicle_3d_models m ON m.id = s.vehicle_3d_model_id
  WHERE s.id = NEW.slot_id;

  SELECT pc.code INTO prod_category_code
  FROM products p JOIN product_categories pc ON pc.id = p.category_id
  WHERE p.id = opt_product;

  is_wheel := (coalesce(opt_category_code, '') ILIKE '%wheel%')
           OR (coalesce(prod_category_code, '') ILIKE '%wheel%');

  -- A verified record counts only when its scope actually covers this vehicle: the
  -- same generation, or a year, trim or configuration that belongs to that
  -- generation (and to the model's year, when the model pins one). A verified
  -- record for some other vehicle never satisfies the gate.
  SELECT count(*) INTO matched
  FROM compatibility_records cr
  WHERE cr.product_id = opt_product
    AND cr.verification_status = 'verified'
    AND (
      (cr.generation_id IS NOT NULL AND cr.generation_id = v_generation)
      OR (cr.production_year_id IS NOT NULL AND cr.production_year_id = v_production_year)
      OR (cr.trim_id IS NOT NULL AND EXISTS (
            SELECT 1
            FROM trims t
            JOIN production_years py ON py.id = t.production_year_id
            WHERE t.id = cr.trim_id
              AND py.generation_id = v_generation
              AND (v_production_year IS NULL OR py.id = v_production_year)))
      OR (cr.vehicle_configuration_id IS NOT NULL AND EXISTS (
            SELECT 1
            FROM vehicle_configurations vc
            JOIN trims t ON t.id = vc.trim_id
            JOIN production_years py ON py.id = t.production_year_id
            WHERE vc.id = cr.vehicle_configuration_id
              AND py.generation_id = v_generation
              AND (v_production_year IS NULL OR py.id = v_production_year)))
    );

  IF matched = 0 THEN
    -- Two different failures, told apart in the message so a reviewer can see which one fired:
    -- nothing verified for this product at all, or verified records that cover some other vehicle.
    IF EXISTS (SELECT 1 FROM compatibility_records cr2
               WHERE cr2.product_id = opt_product AND cr2.verification_status = 'verified') THEN
      RAISE EXCEPTION 'standard 4: option % offers product %, whose verified compatibility records do not cover vehicle generation % (production year %)',
        NEW.option_id, opt_product, v_generation, v_production_year
        USING ERRCODE = 'check_violation';
    ELSE
      RAISE EXCEPTION 'standard 4: option % offers product %, which has no verified compatibility record at all',
        NEW.option_id, opt_product
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF is_wheel THEN
    -- Presence is not enough: the four values have to be usable. A wheel with no
    -- diameter, a negative width, a bolt pattern that is not "5x120" shaped, or an
    -- offset outside what a car can take is not a fitment, whatever rows exist.
    SELECT ps.value_number INTO diameter
    FROM product_specifications ps
    JOIN specification_definitions sd ON sd.id = ps.definition_id
    WHERE ps.product_id = opt_product AND sd.scope = 'product' AND sd.code = 'diameter_in';

    IF diameter IS NULL OR diameter <= 0 OR diameter > 30 THEN
      RAISE EXCEPTION 'standard 4: wheel product % has no usable diameter_in (needs a positive diameter in inches, at most 30)',
        opt_product
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT ps.value_number INTO width
    FROM product_specifications ps
    JOIN specification_definitions sd ON sd.id = ps.definition_id
    WHERE ps.product_id = opt_product AND sd.scope = 'product' AND sd.code = 'width_in';

    IF width IS NULL OR width <= 0 OR width > 20 THEN
      RAISE EXCEPTION 'standard 4: wheel product % has no usable width_in (needs a positive width in inches, at most 20)',
        opt_product
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT ps.value_text INTO bolt_pattern
    FROM product_specifications ps
    JOIN specification_definitions sd ON sd.id = ps.definition_id
    WHERE ps.product_id = opt_product AND sd.scope = 'product' AND sd.code = 'bolt_pattern';

    IF bolt_pattern IS NULL OR bolt_pattern !~ '^[0-9]{1,2}x[0-9]{2,3}(\.[0-9]+)?$' THEN
      RAISE EXCEPTION 'standard 4: wheel product % has no usable bolt_pattern (needs a PCD such as 5x120 or 5x120.65)',
        opt_product
        USING ERRCODE = 'check_violation';
    END IF;

    SELECT ps.value_number INTO offset_mm
    FROM product_specifications ps
    JOIN specification_definitions sd ON sd.id = ps.definition_id
    WHERE ps.product_id = opt_product AND sd.scope = 'product' AND sd.code = 'offset_mm';

    IF offset_mm IS NULL OR offset_mm < -60 OR offset_mm > 80 THEN
      RAISE EXCEPTION 'standard 4: wheel product % has no usable offset_mm (needs an ET between -60 and 80 mm)',
        opt_product
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_vehicle_slot_options_fitment ON vehicle_slot_options;
CREATE TRIGGER trg_vehicle_slot_options_fitment
  BEFORE INSERT OR UPDATE OF option_id, verification_status ON vehicle_slot_options
  FOR EACH ROW EXECUTE FUNCTION assert_slot_option_fitment();

-- ---------------------------------------------------------------------------
-- Standard 3: interior camera presets, and the A-B comparison data shape.
-- ---------------------------------------------------------------------------
CREATE TABLE camera_presets (
  id uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  vehicle_3d_model_id uuid NOT NULL REFERENCES vehicle_3d_models(id) ON DELETE CASCADE,
  code varchar(40) NOT NULL,
  kind varchar(10) NOT NULL CHECK (kind IN ('exterior', 'interior')),
  position jsonb NOT NULL,
  target jsonb NOT NULL,
  fov numeric(4, 1) NOT NULL DEFAULT 40,
  sort_order smallint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT (now()),
  updated_at timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT uq_camera_presets_model_code UNIQUE (vehicle_3d_model_id, code),
  CONSTRAINT ck_camera_presets_position CHECK (jsonb_array_length(position) = 3),
  CONSTRAINT ck_camera_presets_target CHECK (jsonb_array_length(target) = 3),
  CONSTRAINT ck_camera_presets_fov CHECK (fov > 0 AND fov < 180)
);

CREATE INDEX ix_camera_presets_model_kind ON camera_presets (vehicle_3d_model_id, kind, sort_order);

COMMENT ON TABLE camera_presets IS
  'Standard 3: named camera positions per 3D model, interior presets included, so the studio can offer an inspectable interior instead of one fixed orbit camera.';

-- A-B comparison over two stored configurations: one row per slot that differs,
-- plus rows where a slot exists on only one side.
CREATE OR REPLACE FUNCTION compare_builds(build_a uuid, build_b uuid) RETURNS TABLE (
  slot_id uuid,
  option_a uuid,
  option_b uuid,
  material_a uuid,
  material_b uuid,
  state text
)
LANGUAGE sql STABLE AS $$
  WITH a AS (
    SELECT bs.slot_id, bs.option_id, bs.material_id
    FROM build_selections bs
    WHERE bs.build_configuration_id = build_a
  ), b AS (
    SELECT bs.slot_id, bs.option_id, bs.material_id
    FROM build_selections bs
    WHERE bs.build_configuration_id = build_b
  )
  SELECT
    coalesce(a.slot_id, b.slot_id) AS slot_id,
    a.option_id, b.option_id, a.material_id, b.material_id,
    CASE
      WHEN a.slot_id IS NULL THEN 'only_in_b'
      WHEN b.slot_id IS NULL THEN 'only_in_a'
      WHEN a.option_id IS NOT DISTINCT FROM b.option_id
       AND a.material_id IS NOT DISTINCT FROM b.material_id THEN 'same'
      ELSE 'changed'
    END AS state
  FROM a FULL OUTER JOIN b ON a.slot_id = b.slot_id
$$;

COMMENT ON FUNCTION compare_builds(uuid, uuid) IS
  'Standard 3: the data shape for the A-B comparison. One row per slot with both sides and a state of same, changed, only_in_a or only_in_b. The comparison view itself is UI work that is not part of this migration.';

-- Down Migration
DROP FUNCTION IF EXISTS compare_builds(uuid, uuid);
DROP TABLE IF EXISTS camera_presets;
DROP TRIGGER IF EXISTS trg_vehicle_slot_options_fitment ON vehicle_slot_options;
DROP FUNCTION IF EXISTS assert_slot_option_fitment();
DROP TRIGGER IF EXISTS trg_saved_builds_model_generation ON saved_builds;
DROP FUNCTION IF EXISTS assert_build_model_matches_configuration();
DROP TRIGGER IF EXISTS trg_vehicle_3d_models_publishable ON vehicle_3d_models;
DROP FUNCTION IF EXISTS assert_3d_model_publishable();
DROP TRIGGER IF EXISTS trg_assets_3d_publishable ON assets_3d;
DROP FUNCTION IF EXISTS assert_3d_asset_publishable();
DELETE FROM specification_definitions
WHERE scope = 'product'
  AND code IN ('diameter_in', 'width_in', 'bolt_pattern', 'offset_mm');
