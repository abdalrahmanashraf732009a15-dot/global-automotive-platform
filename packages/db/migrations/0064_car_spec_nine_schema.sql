-- Up Migration
-- ---------------------------------------------------------------------------
-- 0064 — the nine-decision car-spec schema package (reviewer, 2026-12-31)
--
-- Source decisions: shared/car-spec-schema-decisions-2000.md (nine decisions)
-- and shared/car-spec-completeness-checklist-2000.md (completeness rule and
-- the nine schema gaps in its section 16). This migration is schema, gates
-- and reports only: it imports no model batch, invents no value and publishes
-- no price.
--
-- Decision 8 inventory, read from this branch at d722c6f plus the in-flight
-- 0063: migrations 0041, 0045, 0050, 0052 and 0057 are present as files and
-- their columns are the ones extended below (0050 specification fields,
-- 0057 trim/configuration lifecycle and body_style, 0041 seats/doors/top
-- speed, 0045 source-record identity, 0052 generation provenance). The
-- production database's applied level is NOT proven from the repository, so
-- nothing here claims it: every statement is plain ADD/CREATE (never
-- IF NOT EXISTS), so a database missing a predecessor column fails closed
-- instead of silently diverging, and no expanded field may be imported into
-- production until its schema level is confirmed there.
--
-- What each decision becomes here:
--  1. field_provenance: one active record per (entity, field) with source,
--     URL as read, retrieval date, evidence, measurement definition, market/
--     generation/year/trim context, raw value/unit, derivation and
--     not-applicable reasons, verification and supersedes history.
--  2. dimensions.width_body_mm / width_with_mirrors_mm / width_mirrors_state;
--     width_mm stays as a deprecated legacy column, never backfilled from an
--     undefined definition and excluded from qualified reads.
--  3. consumption_cycle / electric_range_cycle (wltp, cltc, epa, nedc, jc08,
--     other_documented, not_stated); existing figures are marked not_stated,
--     which is their honest qualification state, never a guessed cycle.
--  4. battery_capacity_gross_kwh / _usable_kwh beside the legacy
--     battery_capacity_kwh, plus structured AC/DC charge power and SOC
--     windows; no gross<->usable derivation exists anywhere.
--  5. Hydrogen/fuel-cell fields with their own units and cycles.
--  6. Canonical value sets for fuel, electrification, body, segment,
--     transmission/drivetrain codes, airbag positions and power/torque
--     bases. Existing values are mapped by the written map below or moved
--     to car_spec_value_quarantine with their raw text preserved and the
--     canonical column left NULL (unresolved, blocking completeness);
--     nothing is silently rewritten or dropped. Crossover becomes
--     body_style=suv with body_subtype=crossover. A segment that carries a
--     body (sedan/suv/...) moves to body_style when that is empty.
--  7. model_aliases and model_identity_relations; the approved Arabic name
--     stays in translations (vehicle_model/name/ar) and a deferred trigger
--     requires an active field_provenance record stating its origin
--     (official_arabic or editorial_transliteration). Search reads aliases.
--  8. The inventory above; plain statements fail closed on divergence.
--  9. payload, towing, pickup-bed and off-road angle fields on dimensions.
--
-- Rollback refuses while any row carries data this migration added or any
-- legacy value was mapped/quarantined by it: dropping the columns would
-- delete the only copy. On an empty database up/down/up round-trips.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- 1. Per-field provenance
-- ---------------------------------------------------------------------------
CREATE TABLE field_provenance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN (
    'vehicle_model', 'vehicle_configuration', 'generation', 'trim',
    'engine_configuration', 'dimensions')),
  entity_id uuid NOT NULL,
  field_code text NOT NULL CHECK (btrim(field_code) <> ''),
  resolution_status text NOT NULL CHECK (resolution_status IN (
    'value_verified', 'not_published_by_source', 'not_applicable',
    'derived_value', 'not_recorded', 'conflict_open')),
  canonical_value text,
  raw_value_text text,
  raw_unit text,
  source_id uuid REFERENCES data_sources (id) DEFERRABLE,
  source_url text,
  retrieved_at date,
  evidence_text text,
  measurement_definition text,
  market_id uuid REFERENCES markets (id) DEFERRABLE,
  generation_id uuid REFERENCES generations (id) DEFERRABLE,
  model_year smallint,
  trim_name text,
  derivation_rule text,
  derivation_source_provenance_id uuid REFERENCES field_provenance (id) DEFERRABLE,
  not_applicable_reason text,
  origin_code text CHECK (origin_code IS NULL OR origin_code IN (
    'official_arabic', 'editorial_transliteration')),
  other_documented_reason text,
  approved_by text,
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status IN (
    'unverified', 'in_review', 'verified', 'rejected', 'deprecated')),
  verified_by uuid REFERENCES users (id) DEFERRABLE,
  verified_at timestamptz,
  supersedes_id uuid REFERENCES field_provenance (id) DEFERRABLE,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_field_provenance_sourced CHECK (
    resolution_status NOT IN ('value_verified', 'not_published_by_source')
    OR (source_id IS NOT NULL AND btrim(coalesce(source_url, '')) <> ''
        AND retrieved_at IS NOT NULL AND btrim(coalesce(evidence_text, '')) <> '')),
  CONSTRAINT ck_field_provenance_raw CHECK (
    resolution_status <> 'value_verified' OR btrim(coalesce(raw_value_text, '')) <> ''),
  CONSTRAINT ck_field_provenance_derived CHECK (
    resolution_status <> 'derived_value'
    OR (btrim(coalesce(derivation_rule, '')) <> ''
        AND derivation_source_provenance_id IS NOT NULL)),
  CONSTRAINT ck_field_provenance_not_applicable CHECK (
    resolution_status <> 'not_applicable'
    OR btrim(coalesce(not_applicable_reason, '')) <> ''),
  CONSTRAINT ck_field_provenance_arabic_origin CHECK (
    field_code <> 'model_name_ar' OR resolution_status <> 'value_verified'
    OR origin_code IS NOT NULL),
  CONSTRAINT ck_field_provenance_other_documented CHECK (
    canonical_value IS DISTINCT FROM 'other_documented'
    OR (btrim(coalesce(other_documented_reason, '')) <> ''
        AND btrim(coalesce(approved_by, '')) <> '')),
  CONSTRAINT ck_field_provenance_verified CHECK (
    verification_status <> 'verified'
    OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)),
  CONSTRAINT ck_field_provenance_not_self_supersede CHECK (
    supersedes_id IS NULL OR supersedes_id <> id),
  CONSTRAINT ck_field_provenance_measurement CHECK (
    resolution_status <> 'value_verified'
    OR field_code NOT IN (
      'width_body_mm', 'width_with_mirrors_mm', 'consumption_city_l_per_100km',
      'consumption_highway_l_per_100km', 'consumption_combined_l_per_100km',
      'fuel_consumption_km_per_l', 'electric_range_km',
      'battery_capacity_gross_kwh', 'battery_capacity_usable_kwh',
      'charge_time_ac_hours', 'charge_time_dc_minutes',
      'hydrogen_range_km', 'hydrogen_consumption_kg_per_100km',
      'hydrogen_refuel_time_minutes', 'power_hp', 'power_kw', 'power_ps',
      'torque_nm', 'kerb_weight_kg', 'curb_weight_kg', 'gross_weight_kg',
      'boot_capacity_l', 'cargo_volume_l', 'doors', 'payload_kg',
      'towing_braked_kg', 'towing_unbraked_kg')
    OR btrim(coalesce(measurement_definition, '')) <> '')
);
CREATE UNIQUE INDEX uq_field_provenance_active
  ON field_provenance (entity_type, entity_id, field_code) WHERE is_active;
CREATE INDEX ix_field_provenance_entity
  ON field_provenance (entity_type, entity_id) WHERE is_active;
CREATE INDEX ix_field_provenance_field_status
  ON field_provenance (field_code, resolution_status) WHERE is_active;

COMMENT ON TABLE field_provenance IS
  'One active provenance/resolution record per (entity, field): source, URL as read, retrieval date, evidence, measurement definition and context for that single value. not_recorded and conflict_open block completeness; a row-level source_id never proves an individual value (0064 decision 1).';

CREATE FUNCTION validate_field_provenance() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE entity_exists boolean;
BEGIN
  SELECT CASE NEW.entity_type
    WHEN 'vehicle_model' THEN EXISTS (SELECT 1 FROM vehicle_models WHERE id = NEW.entity_id)
    WHEN 'vehicle_configuration' THEN EXISTS (SELECT 1 FROM vehicle_configurations WHERE id = NEW.entity_id)
    WHEN 'generation' THEN EXISTS (SELECT 1 FROM generations WHERE id = NEW.entity_id)
    WHEN 'trim' THEN EXISTS (SELECT 1 FROM trims WHERE id = NEW.entity_id)
    WHEN 'engine_configuration' THEN EXISTS (SELECT 1 FROM engine_configurations WHERE id = NEW.entity_id)
    WHEN 'dimensions' THEN EXISTS (SELECT 1 FROM dimensions WHERE id = NEW.entity_id)
  END INTO entity_exists;
  IF NOT entity_exists THEN
    RAISE EXCEPTION 'field_provenance: no % % exists', NEW.entity_type, NEW.entity_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF NEW.supersedes_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM field_provenance p WHERE p.id = NEW.supersedes_id
      AND p.entity_type = NEW.entity_type AND p.entity_id = NEW.entity_id
      AND p.field_code = NEW.field_code) THEN
    RAISE EXCEPTION 'field_provenance: supersedes_id must name the same entity and field'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.derivation_source_provenance_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM field_provenance p WHERE p.id = NEW.derivation_source_provenance_id
      AND p.resolution_status IN ('value_verified', 'derived_value')) THEN
    RAISE EXCEPTION 'field_provenance: a derived value needs a documented source value'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_field_provenance_validate
  BEFORE INSERT OR UPDATE ON field_provenance
  FOR EACH ROW EXECUTE FUNCTION validate_field_provenance();

-- ---------------------------------------------------------------------------
-- 7. Aliases and identity relations (tables first; search is rewired below)
-- ---------------------------------------------------------------------------
CREATE FUNCTION normalize_model_alias(raw text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT regexp_replace(
    translate(lower(coalesce(raw, '')), 'أإآةى', 'اااهي'),
    '[^a-z0-9؀-ۿ]+', '', 'g')
$$;
COMMENT ON FUNCTION normalize_model_alias(text) IS
  'Alias identity key: case/Arabic-variant folding with spaces and punctuation removed, so spelling variants collide visibly instead of creating a second model (0064 decision 7).';

CREATE TABLE model_aliases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  model_id uuid NOT NULL REFERENCES vehicle_models (id) DEFERRABLE,
  brand_id uuid NOT NULL REFERENCES brands (id) DEFERRABLE,
  alias_name text NOT NULL CHECK (btrim(alias_name) <> ''),
  alias_name_ar text CHECK (alias_name_ar IS NULL OR btrim(alias_name_ar) <> ''),
  normalized_alias text NOT NULL CHECK (normalized_alias <> ''),
  alias_type text NOT NULL CHECK (alias_type IN (
    'market_name', 'export_name', 'former_name', 'spelling_variant')),
  market text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'superseded', 'withdrawn')),
  provenance_id uuid NOT NULL REFERENCES field_provenance (id) DEFERRABLE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX uq_model_aliases_brand_normalized
  ON model_aliases (brand_id, normalized_alias) WHERE status = 'active';
CREATE INDEX ix_model_aliases_model ON model_aliases (model_id) WHERE status = 'active';
CREATE INDEX ix_model_aliases_search
  ON model_aliases USING gin (search_normalize(alias_name || ' ' || coalesce(alias_name_ar, '')) gin_trgm_ops);

CREATE TABLE model_identity_relations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_model_id uuid NOT NULL REFERENCES vehicle_models (id) DEFERRABLE,
  to_model_id uuid NOT NULL REFERENCES vehicle_models (id) DEFERRABLE,
  relation_type text NOT NULL CHECK (relation_type IN (
    'alias_of', 'rebadge_of', 'successor_of', 'predecessor_of', 'body_variant_of')),
  reason text NOT NULL CHECK (btrim(reason) <> ''),
  provenance_id uuid NOT NULL REFERENCES field_provenance (id) DEFERRABLE,
  decided_by text NOT NULL CHECK (btrim(decided_by) <> ''),
  decided_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'superseded', 'withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_model_identity_not_self CHECK (from_model_id <> to_model_id)
);
CREATE UNIQUE INDEX uq_model_identity_relations_active
  ON model_identity_relations (from_model_id, to_model_id, relation_type)
  WHERE status = 'active';

COMMENT ON TABLE model_aliases IS
  'Market/export/former/spelling names of a model. An alias never creates a model in the count; a normalized collision inside the brand stops approval (0064 decision 7). catalog_aliases (0057) stays for retired catalogue rows and never holds model names.';
COMMENT ON TABLE model_identity_relations IS
  'alias_of / rebadge_of / successor_of / predecessor_of / body_variant_of between models, each with its reason, provenance and decision author (0064 decision 7).';

CREATE FUNCTION validate_model_alias() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vehicle_models vm
                  WHERE vm.id = NEW.model_id AND vm.brand_id = NEW.brand_id) THEN
    RAISE EXCEPTION 'model_aliases: brand_id must be the model''s own brand'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.normalized_alias <> normalize_model_alias(NEW.alias_name) THEN
    RAISE EXCEPTION 'model_aliases: normalized_alias must be normalize_model_alias(alias_name)'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM field_provenance p WHERE p.id = NEW.provenance_id
                  AND p.entity_type = 'vehicle_model' AND p.entity_id = NEW.model_id
                  AND p.field_code IN ('aliases', 'model_aliases')) THEN
    RAISE EXCEPTION 'model_aliases: provenance must be the model''s aliases record'
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.status = 'active' AND EXISTS (
    SELECT 1 FROM vehicle_models vm WHERE vm.brand_id = NEW.brand_id
      AND (normalize_model_alias(vm.name) = NEW.normalized_alias
           OR normalize_model_alias(vm.slug) = NEW.normalized_alias
           OR (NEW.alias_name_ar IS NOT NULL
               AND normalize_model_alias(vm.name) = normalize_model_alias(NEW.alias_name_ar)))) THEN
    RAISE EXCEPTION 'model_aliases: alias collides with a model name/slug in the same brand; identity decision required'
      USING ERRCODE = 'unique_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_model_aliases_validate
  BEFORE INSERT OR UPDATE ON model_aliases
  FOR EACH ROW EXECUTE FUNCTION validate_model_alias();

CREATE FUNCTION validate_model_identity_relation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM field_provenance p WHERE p.id = NEW.provenance_id
                  AND p.entity_type = 'vehicle_model' AND p.entity_id = NEW.from_model_id
                  AND p.field_code = 'identity_relations') THEN
    RAISE EXCEPTION 'model_identity_relations: provenance must be the from-model identity_relations record'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_model_identity_relations_validate
  BEFORE INSERT OR UPDATE ON model_identity_relations
  FOR EACH ROW EXECUTE FUNCTION validate_model_identity_relation();

-- The approved Arabic name lives in translations; a deferred trigger lets a
-- transaction write the translation and its provenance in either order, and
-- refuses at commit if the origin record is missing.
CREATE FUNCTION validate_arabic_model_name() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.entity_type = 'vehicle_model' AND NEW.field = 'name' AND NEW.locale_code = 'ar'
     AND NOT EXISTS (
       SELECT 1 FROM field_provenance p
        WHERE p.entity_type = 'vehicle_model' AND p.entity_id = NEW.entity_id
          AND p.field_code = 'model_name_ar' AND p.is_active
          AND p.resolution_status = 'value_verified' AND p.origin_code IS NOT NULL) THEN
    RAISE EXCEPTION 'translations: an approved Arabic model name needs an active model_name_ar provenance record stating official_arabic or editorial_transliteration'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER trg_translations_arabic_model_name
  AFTER INSERT OR UPDATE ON translations
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION validate_arabic_model_name();

-- Legacy canonical-value report: every pre-0064 value the written map moved
-- or could not map, with its raw text. Unresolved rows block completeness.
CREATE TABLE car_spec_value_quarantine (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL,
  entity_id uuid NOT NULL,
  field_code text NOT NULL,
  raw_value text NOT NULL,
  action text NOT NULL CHECK (action IN ('mapped', 'moved_to_body_style', 'unresolved')),
  canonical_value text,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_car_spec_quarantine_unresolved
  ON car_spec_value_quarantine (entity_type, entity_id, field_code)
  WHERE action = 'unresolved';
COMMENT ON TABLE car_spec_value_quarantine IS
  'Fate of every pre-0064 non-canonical value: mapped by the written map, moved from segment to body_style, or unresolved with raw text preserved and the canonical column NULL. Unresolved blocks completeness (0064 decision 6).';

-- ---------------------------------------------------------------------------
-- 2, 9. Dimensions: qualified width, payload/towing/pickup/off-road fields
-- ---------------------------------------------------------------------------
ALTER TABLE dimensions
  ADD COLUMN width_body_mm int,
  ADD COLUMN width_with_mirrors_mm int,
  ADD COLUMN width_mirrors_state text,
  ADD COLUMN boot_capacity_l int,
  ADD COLUMN payload_kg int,
  ADD COLUMN towing_braked_kg int,
  ADD COLUMN towing_unbraked_kg int,
  ADD COLUMN pickup_bed_length_mm int,
  ADD COLUMN pickup_bed_width_mm int,
  ADD COLUMN pickup_bed_height_mm int,
  ADD COLUMN approach_angle_deg numeric(5, 2),
  ADD COLUMN departure_angle_deg numeric(5, 2),
  ADD COLUMN breakover_angle_deg numeric(5, 2);
ALTER TABLE dimensions
  ADD CONSTRAINT ck_dimensions_width_body CHECK (width_body_mm IS NULL OR width_body_mm > 0),
  ADD CONSTRAINT ck_dimensions_width_mirrors CHECK (width_with_mirrors_mm IS NULL OR width_with_mirrors_mm > 0),
  ADD CONSTRAINT ck_dimensions_width_mirrors_state CHECK (
    width_mirrors_state IS NULL OR width_mirrors_state IN ('open', 'folded', 'not_stated')),
  ADD CONSTRAINT ck_dimensions_width_mirrors_needs_state CHECK (
    width_with_mirrors_mm IS NULL OR width_mirrors_state IS NOT NULL),
  ADD CONSTRAINT ck_dimensions_boot CHECK (boot_capacity_l IS NULL OR boot_capacity_l > 0),
  ADD CONSTRAINT ck_dimensions_payload CHECK (payload_kg IS NULL OR payload_kg > 0),
  ADD CONSTRAINT ck_dimensions_towing_braked CHECK (towing_braked_kg IS NULL OR towing_braked_kg > 0),
  ADD CONSTRAINT ck_dimensions_towing_unbraked CHECK (towing_unbraked_kg IS NULL OR towing_unbraked_kg > 0),
  ADD CONSTRAINT ck_dimensions_bed_length CHECK (pickup_bed_length_mm IS NULL OR pickup_bed_length_mm > 0),
  ADD CONSTRAINT ck_dimensions_bed_width CHECK (pickup_bed_width_mm IS NULL OR pickup_bed_width_mm > 0),
  ADD CONSTRAINT ck_dimensions_bed_height CHECK (pickup_bed_height_mm IS NULL OR pickup_bed_height_mm > 0),
  ADD CONSTRAINT ck_dimensions_approach CHECK (approach_angle_deg IS NULL OR (approach_angle_deg > 0 AND approach_angle_deg < 180)),
  ADD CONSTRAINT ck_dimensions_departure CHECK (departure_angle_deg IS NULL OR (departure_angle_deg > 0 AND departure_angle_deg < 180)),
  ADD CONSTRAINT ck_dimensions_breakover CHECK (breakover_angle_deg IS NULL OR (breakover_angle_deg > 0 AND breakover_angle_deg < 180));
COMMENT ON COLUMN dimensions.width_mm IS
  'DEPRECATED legacy width with no recorded definition (body or mirrors unknown). Read-only history: never written by new imports, never displayed as body/mirror width, never counted complete. A value moves to width_body_mm or width_with_mirrors_mm only when its source definition is proven in field_provenance (0064 decision 2).';
COMMENT ON COLUMN dimensions.width_body_mm IS
  'Body width in mm excluding mirrors, or exactly as the source defines it, with that definition in field_provenance (0064).';
COMMENT ON COLUMN dimensions.width_with_mirrors_mm IS
  'Overall width in mm including mirrors; width_mirrors_state (open/folded/not_stated) is mandatory beside it. Never derived from body width (0064).';
COMMENT ON COLUMN dimensions.payload_kg IS
  'Maximum payload in kg as published, with its definition in field_provenance. Never derived from gross minus kerb weight (0064 decision 9).';
COMMENT ON COLUMN dimensions.boot_capacity_l IS
  'Boot capacity in litres with seat position/method in field_provenance. A pickup bed is not boot capacity unless the source defines it so (0064).';

-- ---------------------------------------------------------------------------
-- 3, 4, 5. Configuration energy qualification and hydrogen fields
-- ---------------------------------------------------------------------------
ALTER TABLE vehicle_configurations
  ADD COLUMN fuel_consumption_km_per_l numeric(6, 2),
  ADD COLUMN consumption_cycle text,
  ADD COLUMN electric_range_cycle text,
  ADD COLUMN battery_capacity_gross_kwh numeric(7, 2),
  ADD COLUMN battery_capacity_usable_kwh numeric(7, 2),
  ADD COLUMN charge_ac_power_kw numeric(7, 2),
  ADD COLUMN charge_ac_soc_from_pct smallint,
  ADD COLUMN charge_ac_soc_to_pct smallint,
  ADD COLUMN charge_dc_power_kw numeric(7, 2),
  ADD COLUMN charge_dc_soc_from_pct smallint,
  ADD COLUMN charge_dc_soc_to_pct smallint,
  ADD COLUMN charging_conditions_note text,
  ADD COLUMN hydrogen_tank_capacity_kg numeric(7, 3),
  ADD COLUMN hydrogen_tank_count smallint,
  ADD COLUMN hydrogen_storage_pressure_bar int,
  ADD COLUMN fuel_cell_power_kw numeric(7, 2),
  ADD COLUMN hydrogen_range_km int,
  ADD COLUMN hydrogen_range_cycle text,
  ADD COLUMN hydrogen_consumption_kg_per_100km numeric(6, 3),
  ADD COLUMN hydrogen_consumption_cycle text,
  ADD COLUMN hydrogen_refuel_time_minutes numeric(6, 2),
  ADD COLUMN hydrogen_refuel_conditions text,
  ADD COLUMN other_documented_reason text,
  ADD COLUMN other_documented_approved_by text;

-- Existing consumption/range figures keep their numbers and gain the honest
-- qualification state not_stated: stored, not comparable, not complete.
UPDATE vehicle_configurations SET consumption_cycle = 'not_stated'
 WHERE consumption_cycle IS NULL
   AND (consumption_city_l_per_100km IS NOT NULL
        OR consumption_highway_l_per_100km IS NOT NULL
        OR consumption_combined_l_per_100km IS NOT NULL);
UPDATE vehicle_configurations SET electric_range_cycle = 'not_stated'
 WHERE electric_range_cycle IS NULL AND electric_range_km IS NOT NULL;

ALTER TABLE vehicle_configurations
  ADD CONSTRAINT ck_vcfg_consumption_cycle CHECK (
    consumption_cycle IS NULL OR consumption_cycle IN
      ('wltp', 'cltc', 'epa', 'nedc', 'jc08', 'other_documented', 'not_stated')),
  ADD CONSTRAINT ck_vcfg_electric_range_cycle CHECK (
    electric_range_cycle IS NULL OR electric_range_cycle IN
      ('wltp', 'cltc', 'epa', 'nedc', 'jc08', 'other_documented', 'not_stated')),
  ADD CONSTRAINT ck_vcfg_consumption_needs_cycle CHECK (
    (consumption_city_l_per_100km IS NULL AND consumption_highway_l_per_100km IS NULL
     AND consumption_combined_l_per_100km IS NULL AND fuel_consumption_km_per_l IS NULL)
    OR consumption_cycle IS NOT NULL),
  ADD CONSTRAINT ck_vcfg_range_needs_cycle CHECK (
    electric_range_km IS NULL OR electric_range_cycle IS NOT NULL),
  ADD CONSTRAINT ck_vcfg_fuel_consumption_km_l CHECK (
    fuel_consumption_km_per_l IS NULL OR fuel_consumption_km_per_l > 0),
  ADD CONSTRAINT ck_vcfg_battery_gross CHECK (
    battery_capacity_gross_kwh IS NULL OR battery_capacity_gross_kwh > 0),
  ADD CONSTRAINT ck_vcfg_battery_usable CHECK (
    battery_capacity_usable_kwh IS NULL OR battery_capacity_usable_kwh > 0),
  ADD CONSTRAINT ck_vcfg_charge_ac_power CHECK (charge_ac_power_kw IS NULL OR charge_ac_power_kw > 0),
  ADD CONSTRAINT ck_vcfg_charge_dc_power CHECK (charge_dc_power_kw IS NULL OR charge_dc_power_kw > 0),
  ADD CONSTRAINT ck_vcfg_charge_ac_soc CHECK (
    (charge_ac_soc_from_pct IS NULL AND charge_ac_soc_to_pct IS NULL)
    OR (charge_ac_soc_from_pct >= 0 AND charge_ac_soc_to_pct <= 100
        AND charge_ac_soc_from_pct < charge_ac_soc_to_pct)),
  ADD CONSTRAINT ck_vcfg_charge_dc_soc CHECK (
    (charge_dc_soc_from_pct IS NULL AND charge_dc_soc_to_pct IS NULL)
    OR (charge_dc_soc_from_pct >= 0 AND charge_dc_soc_to_pct <= 100
        AND charge_dc_soc_from_pct < charge_dc_soc_to_pct)),
  ADD CONSTRAINT ck_vcfg_hydrogen_tank CHECK (
    hydrogen_tank_capacity_kg IS NULL OR hydrogen_tank_capacity_kg > 0),
  ADD CONSTRAINT ck_vcfg_hydrogen_tank_count CHECK (
    hydrogen_tank_count IS NULL OR hydrogen_tank_count > 0),
  ADD CONSTRAINT ck_vcfg_hydrogen_pressure CHECK (
    hydrogen_storage_pressure_bar IS NULL OR hydrogen_storage_pressure_bar > 0),
  ADD CONSTRAINT ck_vcfg_fuel_cell_power CHECK (
    fuel_cell_power_kw IS NULL OR fuel_cell_power_kw > 0),
  ADD CONSTRAINT ck_vcfg_hydrogen_range CHECK (hydrogen_range_km IS NULL OR hydrogen_range_km > 0),
  ADD CONSTRAINT ck_vcfg_hydrogen_range_cycle CHECK (
    hydrogen_range_cycle IS NULL OR hydrogen_range_cycle IN
      ('wltp', 'cltc', 'epa', 'nedc', 'jc08', 'other_documented', 'not_stated')),
  ADD CONSTRAINT ck_vcfg_hydrogen_range_needs_cycle CHECK (
    hydrogen_range_km IS NULL OR hydrogen_range_cycle IS NOT NULL),
  ADD CONSTRAINT ck_vcfg_hydrogen_consumption CHECK (
    hydrogen_consumption_kg_per_100km IS NULL OR hydrogen_consumption_kg_per_100km > 0),
  ADD CONSTRAINT ck_vcfg_hydrogen_consumption_cycle CHECK (
    hydrogen_consumption_cycle IS NULL OR hydrogen_consumption_cycle IN
      ('wltp', 'cltc', 'epa', 'nedc', 'jc08', 'other_documented', 'not_stated')),
  ADD CONSTRAINT ck_vcfg_hydrogen_consumption_needs_cycle CHECK (
    hydrogen_consumption_kg_per_100km IS NULL OR hydrogen_consumption_cycle IS NOT NULL),
  ADD CONSTRAINT ck_vcfg_hydrogen_refuel CHECK (
    hydrogen_refuel_time_minutes IS NULL OR hydrogen_refuel_time_minutes > 0),
  ADD CONSTRAINT ck_vcfg_other_documented CHECK (
    (body_style IS DISTINCT FROM 'other_documented'
     AND consumption_cycle IS DISTINCT FROM 'other_documented'
     AND electric_range_cycle IS DISTINCT FROM 'other_documented'
     AND hydrogen_range_cycle IS DISTINCT FROM 'other_documented'
     AND hydrogen_consumption_cycle IS DISTINCT FROM 'other_documented'
     AND NOT (airbag_positions @> ARRAY['other_documented']))
    OR (btrim(coalesce(other_documented_reason, '')) <> ''
        AND btrim(coalesce(other_documented_approved_by, '')) <> ''));
COMMENT ON COLUMN vehicle_configurations.battery_capacity_kwh IS
  'DEPRECATED legacy battery capacity with no gross/usable basis. Never written by new imports, never displayed as a resolved capacity, never counted complete; a value moves to gross or usable only when its source states the basis (0064 decision 4).';
COMMENT ON COLUMN vehicle_configurations.consumption_cycle IS
  'Measurement cycle for every consumption figure on this row. not_stated means stored but unqualified: not comparable, not complete. Cycles are never converted into each other (0064 decision 3).';
COMMENT ON COLUMN vehicle_configurations.electric_range_cycle IS
  'Measurement cycle for electric_range_km; not_stated is unqualified (0064 decision 3).';
COMMENT ON COLUMN vehicle_configurations.hydrogen_tank_capacity_kg IS
  'Total hydrogen tank capacity in kg as published. Kilograms, never litres (0064 decision 5).';

-- Power/torque bases and the published pair (decision 6.5).
ALTER TABLE engine_configurations
  ADD COLUMN power_ps numeric(7, 2),
  ADD COLUMN power_basis text,
  ADD COLUMN torque_basis text,
  ADD COLUMN torque_front_nm numeric(7, 2),
  ADD COLUMN torque_rear_nm numeric(7, 2);
ALTER TABLE engine_configurations
  ADD CONSTRAINT ck_engine_cfg_power_ps CHECK (power_ps IS NULL OR power_ps > 0),
  ADD CONSTRAINT ck_engine_cfg_power_basis CHECK (
    power_basis IS NULL OR power_basis IN
      ('engine', 'electric_motor', 'combined_system', 'fuel_cell_system')),
  ADD CONSTRAINT ck_engine_cfg_torque_basis CHECK (
    torque_basis IS NULL OR torque_basis IN
      ('engine', 'electric_motor', 'combined_system', 'fuel_cell_system', 'front_rear_pair')),
  ADD CONSTRAINT ck_engine_cfg_torque_front CHECK (torque_front_nm IS NULL OR torque_front_nm > 0),
  ADD CONSTRAINT ck_engine_cfg_torque_rear CHECK (torque_rear_nm IS NULL OR torque_rear_nm > 0);

ALTER TABLE vehicle_models
  ADD COLUMN body_subtype text,
  ADD COLUMN other_documented_reason text,
  ADD COLUMN other_documented_approved_by text;
ALTER TABLE transmissions
  ADD COLUMN transmission_code text,
  ADD COLUMN other_documented_reason text,
  ADD COLUMN other_documented_approved_by text;
ALTER TABLE drivetrains
  ADD COLUMN drivetrain_code text;

-- ---------------------------------------------------------------------------
-- 6. Canonical values: written map for existing rows, quarantine for the rest
-- ---------------------------------------------------------------------------
-- Body map shared by model and configuration. Returns NULL when unmapped.
CREATE FUNCTION car_spec_map_body(raw text) RETURNS text
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE lower(btrim(coalesce(raw, '')))
    WHEN 'hatchback' THEN 'hatchback'
    WHEN 'sedan' THEN 'sedan'
    WHEN 'saloon' THEN 'sedan'
    WHEN 'liftback' THEN 'liftback'
    WHEN 'coupe' THEN 'coupe'
    WHEN 'convertible' THEN 'convertible'
    WHEN 'cabriolet' THEN 'convertible'
    WHEN 'roadster' THEN 'roadster'
    WHEN 'wagon' THEN 'wagon'
    WHEN 'estate' THEN 'wagon'
    WHEN 'station wagon' THEN 'wagon'
    WHEN 'station wagon (estate)' THEN 'wagon'
    WHEN 'suv' THEN 'suv'
    WHEN 'suv (sport utility vehicle)' THEN 'suv'
    WHEN 'sport utility vehicle' THEN 'suv'
    WHEN 'crossover' THEN 'suv'
    WHEN 'cuv' THEN 'suv'
    WHEN 'crossover utility vehicle' THEN 'suv'
    WHEN 'mpv' THEN 'mpv'
    WHEN 'minivan' THEN 'mpv'
    WHEN 'mini van' THEN 'mpv'
    WHEN 'van' THEN 'van'
    WHEN 'pickup' THEN 'pickup'
    WHEN 'pickup truck' THEN 'pickup'
    WHEN 'pick-up' THEN 'pickup'
    WHEN 'truck' THEN 'truck'
    WHEN 'micro' THEN 'micro_kei'
    WHEN 'kei' THEN 'micro_kei'
    WHEN 'micro/kei' THEN 'micro_kei'
    WHEN 'micro_kei' THEN 'micro_kei'
    WHEN 'other_documented' THEN 'other_documented'
    ELSE NULL END
$$;

-- vehicle_models.body_style (+ crossover subtype)
INSERT INTO car_spec_value_quarantine (entity_type, entity_id, field_code, raw_value, action, canonical_value, reason)
SELECT 'vehicle_model', id, 'body_style', body_style,
       CASE WHEN car_spec_map_body(body_style) IS NULL THEN 'unresolved' ELSE 'mapped' END,
       car_spec_map_body(body_style),
       CASE WHEN car_spec_map_body(body_style) IS NULL
            THEN 'outside the written body map; raw preserved, canonical left NULL'
            ELSE 'written body map (0064 decision 6.3)' END
  FROM vehicle_models
 WHERE body_style IS NOT NULL
   AND body_style IS DISTINCT FROM car_spec_map_body(body_style);
UPDATE vehicle_models SET
  body_subtype = CASE WHEN lower(btrim(body_style)) IN ('crossover', 'cuv', 'crossover utility vehicle')
                      THEN 'crossover' ELSE body_subtype END,
  body_style = car_spec_map_body(body_style)
 WHERE body_style IS NOT NULL;

-- vehicle_configurations.body_style (part of the 0057 identity key: if two
-- active rows would collide after mapping, the unique index fails the whole
-- migration closed for an explicit identity decision, by design).
INSERT INTO car_spec_value_quarantine (entity_type, entity_id, field_code, raw_value, action, canonical_value, reason)
SELECT 'vehicle_configuration', id, 'body_style', body_style,
       CASE WHEN car_spec_map_body(body_style) IS NULL THEN 'unresolved' ELSE 'mapped' END,
       car_spec_map_body(body_style),
       CASE WHEN car_spec_map_body(body_style) IS NULL
            THEN 'outside the written body map (e.g. a door count is not a body); raw preserved, canonical left NULL'
            ELSE 'written body map (0064 decision 6.3)' END
  FROM vehicle_configurations
 WHERE body_style IS NOT NULL
   AND body_style IS DISTINCT FROM car_spec_map_body(body_style);
UPDATE vehicle_configurations SET body_style = car_spec_map_body(body_style)
 WHERE body_style IS NOT NULL;

-- vehicle_models.segment: canonical words stay; a body word moves to
-- body_style when empty; anything else (premium/economy/mid/electric/...)
-- is unresolved rather than guessed into the editorial segment set.
INSERT INTO car_spec_value_quarantine (entity_type, entity_id, field_code, raw_value, action, canonical_value, reason)
SELECT 'vehicle_model', id, 'segment', segment,
       CASE
         WHEN car_spec_map_body(segment) IS NOT NULL AND body_style IS NULL THEN 'moved_to_body_style'
         ELSE 'unresolved' END,
       CASE WHEN car_spec_map_body(segment) IS NOT NULL AND body_style IS NULL
            THEN car_spec_map_body(segment) ELSE NULL END,
       CASE
         WHEN car_spec_map_body(segment) IS NOT NULL AND body_style IS NULL
           THEN 'segment carried a body style; moved to body_style, segment left unresolved (0064 decision 6.4)'
         WHEN car_spec_map_body(segment) IS NOT NULL
           THEN 'segment carried a body style but body_style already states one; raw preserved for decision'
         ELSE 'outside the canonical segment set; raw preserved, segment left NULL' END
  FROM vehicle_models
 WHERE segment IS NOT NULL
   AND lower(btrim(segment)) NOT IN ('city', 'subcompact', 'compact', 'midsize', 'full_size',
        'full-size', 'full size', 'luxury', 'sports', 'supercar', 'off_road', 'off-road',
        'off road', 'commercial', 'other_documented');
UPDATE vehicle_models SET
  body_subtype = CASE WHEN lower(btrim(segment)) IN ('crossover', 'cuv', 'crossover utility vehicle')
                      THEN 'crossover' ELSE body_subtype END,
  body_style = car_spec_map_body(segment)
 WHERE segment IS NOT NULL AND body_style IS NULL
   AND car_spec_map_body(segment) IS NOT NULL
   AND lower(btrim(segment)) NOT IN ('city', 'subcompact', 'compact', 'midsize', 'full_size',
        'full-size', 'full size', 'luxury', 'sports', 'supercar', 'off_road', 'off-road',
        'off road', 'commercial', 'other_documented');
UPDATE vehicle_models SET segment = CASE lower(btrim(segment))
    WHEN 'city' THEN 'city' WHEN 'subcompact' THEN 'subcompact'
    WHEN 'compact' THEN 'compact' WHEN 'midsize' THEN 'midsize'
    WHEN 'full_size' THEN 'full_size' WHEN 'full-size' THEN 'full_size'
    WHEN 'full size' THEN 'full_size' WHEN 'luxury' THEN 'luxury'
    WHEN 'sports' THEN 'sports' WHEN 'supercar' THEN 'supercar'
    WHEN 'off_road' THEN 'off_road' WHEN 'off-road' THEN 'off_road'
    WHEN 'off road' THEN 'off_road' WHEN 'commercial' THEN 'commercial'
    WHEN 'other_documented' THEN 'other_documented'
    ELSE NULL END
 WHERE segment IS NOT NULL;

-- engines.fuel_type
INSERT INTO car_spec_value_quarantine (entity_type, entity_id, field_code, raw_value, action, canonical_value, reason)
SELECT 'engine', id, 'fuel_type', fuel_type,
       CASE WHEN mapped IS NULL THEN 'unresolved' ELSE 'mapped' END, mapped,
       CASE WHEN mapped IS NULL
            THEN 'outside the written fuel map; raw preserved, canonical left NULL'
            ELSE 'written fuel map (0064 decision 6.1)' END
  FROM (SELECT id, fuel_type, CASE lower(btrim(fuel_type))
          WHEN 'petrol' THEN 'petrol' WHEN 'gasoline' THEN 'petrol'
          WHEN 'gas' THEN 'petrol' WHEN 'petrol (gasoline)' THEN 'petrol'
          WHEN 'gasoline (petrol)' THEN 'petrol' WHEN 'diesel' THEN 'diesel'
          WHEN 'hybrid' THEN 'hybrid' WHEN 'petrol hybrid' THEN 'hybrid'
          WHEN 'hybrid petrol' THEN 'hybrid' WHEN 'phev' THEN 'plug_in_hybrid'
          WHEN 'plug-in hybrid' THEN 'plug_in_hybrid'
          WHEN 'plug in hybrid' THEN 'plug_in_hybrid'
          WHEN 'plug_in_hybrid' THEN 'plug_in_hybrid'
          WHEN 'electric' THEN 'electric' WHEN 'electricity' THEN 'electric'
          WHEN 'bev' THEN 'electric' WHEN 'ev' THEN 'electric'
          WHEN 'battery electric' THEN 'electric'
          WHEN 'fcev' THEN 'hydrogen_fuel_cell' WHEN 'fuel cell' THEN 'hydrogen_fuel_cell'
          WHEN 'hydrogen' THEN 'hydrogen_fuel_cell'
          WHEN 'hydrogen fuel cell' THEN 'hydrogen_fuel_cell'
          WHEN 'hydrogen_fuel_cell' THEN 'hydrogen_fuel_cell'
          ELSE NULL END AS mapped
          FROM engines WHERE fuel_type IS NOT NULL) s
 WHERE fuel_type IS DISTINCT FROM mapped;
UPDATE engines SET fuel_type = CASE lower(btrim(fuel_type))
    WHEN 'petrol' THEN 'petrol' WHEN 'gasoline' THEN 'petrol'
    WHEN 'gas' THEN 'petrol' WHEN 'petrol (gasoline)' THEN 'petrol'
    WHEN 'gasoline (petrol)' THEN 'petrol' WHEN 'diesel' THEN 'diesel'
    WHEN 'hybrid' THEN 'hybrid' WHEN 'petrol hybrid' THEN 'hybrid'
    WHEN 'hybrid petrol' THEN 'hybrid' WHEN 'phev' THEN 'plug_in_hybrid'
    WHEN 'plug-in hybrid' THEN 'plug_in_hybrid' WHEN 'plug in hybrid' THEN 'plug_in_hybrid'
    WHEN 'plug_in_hybrid' THEN 'plug_in_hybrid'
    WHEN 'electric' THEN 'electric' WHEN 'electricity' THEN 'electric'
    WHEN 'bev' THEN 'electric' WHEN 'ev' THEN 'electric'
    WHEN 'battery electric' THEN 'electric'
    WHEN 'fcev' THEN 'hydrogen_fuel_cell' WHEN 'fuel cell' THEN 'hydrogen_fuel_cell'
    WHEN 'hydrogen' THEN 'hydrogen_fuel_cell'
    WHEN 'hydrogen fuel cell' THEN 'hydrogen_fuel_cell'
    WHEN 'hydrogen_fuel_cell' THEN 'hydrogen_fuel_cell'
    ELSE NULL END
 WHERE fuel_type IS NOT NULL;

-- engine_configurations.electrification ("hybrid" alone stays unresolved)
INSERT INTO car_spec_value_quarantine (entity_type, entity_id, field_code, raw_value, action, canonical_value, reason)
SELECT 'engine_configuration', id, 'electrification', electrification,
       CASE WHEN mapped IS NULL THEN 'unresolved' ELSE 'mapped' END, mapped,
       CASE WHEN mapped IS NULL
            THEN 'does not define the electrification system (a bare hybrid never does); raw preserved, canonical left NULL'
            ELSE 'written electrification map (0064 decision 6.2)' END
  FROM (SELECT id, electrification, CASE lower(btrim(electrification))
          WHEN 'none' THEN 'none' WHEN 'mild_hybrid' THEN 'mild_hybrid'
          WHEN 'mild hybrid' THEN 'mild_hybrid' WHEN 'mhev' THEN 'mild_hybrid'
          WHEN 'full_hybrid' THEN 'full_hybrid' WHEN 'full hybrid' THEN 'full_hybrid'
          WHEN 'hev' THEN 'full_hybrid' WHEN 'fhev' THEN 'full_hybrid'
          WHEN 'plug_in_hybrid' THEN 'plug_in_hybrid'
          WHEN 'plug-in hybrid' THEN 'plug_in_hybrid' WHEN 'phev' THEN 'plug_in_hybrid'
          WHEN 'battery_electric' THEN 'battery_electric'
          WHEN 'battery electric' THEN 'battery_electric' WHEN 'bev' THEN 'battery_electric'
          WHEN 'fuel_cell' THEN 'fuel_cell' WHEN 'fuel cell' THEN 'fuel_cell'
          WHEN 'fcev' THEN 'fuel_cell' WHEN 'range_extender' THEN 'range_extender'
          WHEN 'range extender' THEN 'range_extender' WHEN 'erev' THEN 'range_extender'
          ELSE NULL END AS mapped
          FROM engine_configurations WHERE electrification IS NOT NULL) s
 WHERE electrification IS DISTINCT FROM mapped;
UPDATE engine_configurations SET electrification = CASE lower(btrim(electrification))
    WHEN 'none' THEN 'none' WHEN 'mild_hybrid' THEN 'mild_hybrid'
    WHEN 'mild hybrid' THEN 'mild_hybrid' WHEN 'mhev' THEN 'mild_hybrid'
    WHEN 'full_hybrid' THEN 'full_hybrid' WHEN 'full hybrid' THEN 'full_hybrid'
    WHEN 'hev' THEN 'full_hybrid' WHEN 'fhev' THEN 'full_hybrid'
    WHEN 'plug_in_hybrid' THEN 'plug_in_hybrid'
    WHEN 'plug-in hybrid' THEN 'plug_in_hybrid' WHEN 'phev' THEN 'plug_in_hybrid'
    WHEN 'battery_electric' THEN 'battery_electric'
    WHEN 'battery electric' THEN 'battery_electric' WHEN 'bev' THEN 'battery_electric'
    WHEN 'fuel_cell' THEN 'fuel_cell' WHEN 'fuel cell' THEN 'fuel_cell'
    WHEN 'fcev' THEN 'fuel_cell' WHEN 'range_extender' THEN 'range_extender'
    WHEN 'range extender' THEN 'range_extender' WHEN 'erev' THEN 'range_extender'
    ELSE NULL END
 WHERE electrification IS NOT NULL;

-- transmissions.transmission_code from the governed type; ecvt/unknown stay
-- NULL (unresolved) rather than being folded into cvt or other_documented.
UPDATE transmissions SET transmission_code = type
 WHERE type IN ('manual', 'automatic', 'cvt', 'dct', 'amt', 'single_speed');
INSERT INTO car_spec_value_quarantine (entity_type, entity_id, field_code, raw_value, action, canonical_value, reason)
SELECT 'transmission', id, 'transmission_code', type, 'unresolved', NULL,
       'governed type has no canonical transmission_code without a reviewer decision; literal stays in transmissions.name/type'
  FROM transmissions WHERE transmission_code IS NULL;

-- drivetrains.drivetrain_code from code/name; AWD and 4WD never merge.
UPDATE drivetrains SET drivetrain_code = CASE
    WHEN lower(btrim(code)) IN ('fwd', 'rwd', 'awd', '4wd') THEN lower(btrim(code))
    WHEN lower(btrim(name)) IN ('front wheel drive', 'front-wheel drive') THEN 'fwd'
    WHEN lower(btrim(name)) IN ('rear wheel drive', 'rear-wheel drive') THEN 'rwd'
    WHEN lower(btrim(name)) IN ('all wheel drive', 'all-wheel drive') THEN 'awd'
    WHEN lower(btrim(name)) IN ('four wheel drive', 'four-wheel drive') THEN '4wd'
    ELSE NULL END;
INSERT INTO car_spec_value_quarantine (entity_type, entity_id, field_code, raw_value, action, canonical_value, reason)
SELECT 'drivetrain', id, 'drivetrain_code', code || ' / ' || name, 'unresolved', NULL,
       'outside the written drivetrain map; raw preserved, canonical left NULL'
  FROM drivetrains WHERE drivetrain_code IS NULL;

-- airbag_positions outside the controlled list: whole array quarantined.
INSERT INTO car_spec_value_quarantine (entity_type, entity_id, field_code, raw_value, action, canonical_value, reason)
SELECT 'vehicle_configuration', id, 'airbag_positions', array_to_string(airbag_positions, ','),
       'unresolved', NULL,
       'contains a position outside the controlled list; raw preserved, canonical left NULL'
  FROM vehicle_configurations
 WHERE airbag_positions IS NOT NULL
   AND NOT (airbag_positions <@ ARRAY['driver_front', 'passenger_front', 'side_front',
             'side_rear', 'curtain', 'knee_driver', 'knee_passenger', 'center_front',
             'other_documented']);
UPDATE vehicle_configurations SET airbag_positions = NULL
 WHERE airbag_positions IS NOT NULL
   AND NOT (airbag_positions <@ ARRAY['driver_front', 'passenger_front', 'side_front',
             'side_rear', 'curtain', 'knee_driver', 'knee_passenger', 'center_front',
             'other_documented']);

-- Canonical CHECKs, added only after the map/quarantine pass above.
ALTER TABLE vehicle_models
  ADD CONSTRAINT ck_vehicle_models_body_style CHECK (body_style IS NULL OR body_style IN (
    'hatchback', 'sedan', 'liftback', 'coupe', 'convertible', 'roadster', 'wagon',
    'suv', 'mpv', 'van', 'pickup', 'truck', 'micro_kei', 'other_documented')),
  ADD CONSTRAINT ck_vehicle_models_body_subtype CHECK (
    body_subtype IS NULL OR (body_subtype = 'crossover' AND body_style = 'suv')),
  ADD CONSTRAINT ck_vehicle_models_segment CHECK (segment IS NULL OR segment IN (
    'city', 'subcompact', 'compact', 'midsize', 'full_size', 'luxury', 'sports',
    'supercar', 'off_road', 'commercial', 'other_documented')),
  ADD CONSTRAINT ck_vehicle_models_other_documented CHECK (
    (body_style IS DISTINCT FROM 'other_documented'
     AND segment IS DISTINCT FROM 'other_documented')
    OR (btrim(coalesce(other_documented_reason, '')) <> ''
        AND btrim(coalesce(other_documented_approved_by, '')) <> ''));
ALTER TABLE vehicle_configurations
  ADD CONSTRAINT ck_vcfg_body_style CHECK (body_style IS NULL OR body_style IN (
    'hatchback', 'sedan', 'liftback', 'coupe', 'convertible', 'roadster', 'wagon',
    'suv', 'mpv', 'van', 'pickup', 'truck', 'micro_kei', 'other_documented')),
  ADD CONSTRAINT ck_vcfg_airbag_positions CHECK (
    airbag_positions IS NULL
    OR (cardinality(airbag_positions) > 0
        AND airbag_positions <@ ARRAY['driver_front', 'passenger_front', 'side_front',
             'side_rear', 'curtain', 'knee_driver', 'knee_passenger', 'center_front',
             'other_documented']));
ALTER TABLE engines
  ADD CONSTRAINT ck_engines_fuel_type CHECK (fuel_type IS NULL OR fuel_type IN (
    'petrol', 'diesel', 'hybrid', 'plug_in_hybrid', 'electric', 'hydrogen_fuel_cell'));
ALTER TABLE engine_configurations
  ADD CONSTRAINT ck_engine_cfg_electrification CHECK (
    electrification IS NULL OR electrification IN (
      'none', 'mild_hybrid', 'full_hybrid', 'plug_in_hybrid',
      'battery_electric', 'fuel_cell', 'range_extender'));
ALTER TABLE transmissions
  ADD CONSTRAINT ck_transmissions_code CHECK (transmission_code IS NULL OR transmission_code IN (
    'manual', 'automatic', 'cvt', 'dct', 'amt', 'single_speed', 'other_documented')),
  ADD CONSTRAINT ck_transmissions_other_documented CHECK (
    transmission_code IS DISTINCT FROM 'other_documented'
    OR (btrim(coalesce(other_documented_reason, '')) <> ''
        AND btrim(coalesce(other_documented_approved_by, '')) <> ''));
ALTER TABLE drivetrains
  ADD CONSTRAINT ck_drivetrains_code CHECK (drivetrain_code IS NULL OR drivetrain_code IN (
    'fwd', 'rwd', 'awd', '4wd'));
COMMENT ON COLUMN vehicle_models.segment IS
  'Editorial segment, separate from body_style and fuel: sedan/suv are bodies, luxury/sports are segments. Canonical set only (0064 decision 6.4).';
COMMENT ON COLUMN vehicle_models.body_subtype IS
  'Optional body subtype; crossover lives here under body_style=suv, never as a rival body (0064).';
COMMENT ON COLUMN transmissions.transmission_code IS
  'Canonical transmission code; the literal source wording stays in transmissions.name (0064 decision 6.5).';
COMMENT ON COLUMN drivetrains.drivetrain_code IS
  'Canonical drivetrain code fwd/rwd/awd/4wd; awd and 4wd are never merged (0064).';

-- Fuel/electrification contradiction gate across the two tables.
CREATE FUNCTION validate_powertrain_pair() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE fuel text; elec text;
BEGIN
  IF TG_TABLE_NAME = 'engine_configurations' THEN
    elec := NEW.electrification;
    SELECT fuel_type INTO fuel FROM engines WHERE id = NEW.engine_id;
  ELSE
    fuel := NEW.fuel_type;
    IF EXISTS (SELECT 1 FROM engine_configurations ec
                WHERE ec.engine_id = NEW.id AND ec.electrification IS NOT NULL
                  AND ((fuel = 'electric' AND ec.electrification IN
                          ('none', 'mild_hybrid', 'full_hybrid', 'plug_in_hybrid', 'fuel_cell'))
                       OR (fuel = 'hydrogen_fuel_cell' AND ec.electrification IN
                          ('none', 'mild_hybrid', 'full_hybrid', 'battery_electric'))
                       OR (fuel IN ('petrol', 'diesel') AND ec.electrification IN
                          ('battery_electric', 'fuel_cell')))) THEN
      RAISE EXCEPTION 'fuel_type % conflicts with a stored electrification', fuel
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN NEW;
  END IF;
  IF fuel IS NOT NULL AND elec IS NOT NULL AND (
       (fuel = 'electric' AND elec IN ('none', 'mild_hybrid', 'full_hybrid', 'plug_in_hybrid', 'fuel_cell'))
       OR (fuel = 'hydrogen_fuel_cell' AND elec IN ('none', 'mild_hybrid', 'full_hybrid', 'battery_electric'))
       OR (fuel IN ('petrol', 'diesel') AND elec IN ('battery_electric', 'fuel_cell'))) THEN
    RAISE EXCEPTION 'fuel_type % conflicts with electrification %', fuel, elec
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER trg_engine_cfg_powertrain_pair
  BEFORE INSERT OR UPDATE OF electrification, engine_id ON engine_configurations
  FOR EACH ROW EXECUTE FUNCTION validate_powertrain_pair();
CREATE TRIGGER trg_engines_powertrain_pair
  BEFORE UPDATE OF fuel_type ON engines
  FOR EACH ROW EXECUTE FUNCTION validate_powertrain_pair();

-- ---------------------------------------------------------------------------
-- Reports: resolution completeness separate from value coverage (decision 1)
-- ---------------------------------------------------------------------------
CREATE VIEW car_spec_provenance_coverage AS
SELECT field_code, resolution_status, count(*)::int AS records
  FROM field_provenance WHERE is_active
 GROUP BY field_code, resolution_status;

CREATE FUNCTION car_spec_resolution_summary(
  p_entity_type text, p_entity_id uuid, p_field_codes text[])
RETURNS TABLE (
  total_fields int, resolved_fields int, not_recorded_fields int,
  conflict_fields int, value_fields int,
  resolution_pct numeric, value_coverage_pct numeric)
LANGUAGE sql STABLE AS $$
  WITH fields AS (SELECT DISTINCT unnest(p_field_codes) AS field_code),
  joined AS (
    SELECT f.field_code, p.resolution_status
      FROM fields f
      LEFT JOIN field_provenance p
        ON p.entity_type = p_entity_type AND p.entity_id = p_entity_id
       AND p.field_code = f.field_code AND p.is_active)
  SELECT count(*)::int,
         count(*) FILTER (WHERE resolution_status IN
           ('value_verified', 'not_published_by_source', 'not_applicable', 'derived_value'))::int,
         count(*) FILTER (WHERE resolution_status IS NULL
                            OR resolution_status = 'not_recorded')::int,
         count(*) FILTER (WHERE resolution_status = 'conflict_open')::int,
         count(*) FILTER (WHERE resolution_status IN ('value_verified', 'derived_value'))::int,
         CASE WHEN count(*) = 0 THEN NULL
              ELSE round(100.0 * count(*) FILTER (WHERE resolution_status IN
                     ('value_verified', 'not_published_by_source', 'not_applicable', 'derived_value'))
                   / count(*), 2) END,
         CASE WHEN count(*) = 0 THEN NULL
              ELSE round(100.0 * count(*) FILTER (WHERE resolution_status IN
                     ('value_verified', 'derived_value')) / count(*), 2) END
    FROM joined
$$;
COMMENT ON FUNCTION car_spec_resolution_summary(text, uuid, text[]) IS
  'Resolution completeness (must reach 100% for approval) kept separate from value coverage; a missing provenance record counts as not_recorded (0064 decision 1).';

CREATE VIEW car_spec_unqualified_configurations AS
SELECT vc.id AS vehicle_configuration_id,
       (d.width_mm IS NOT NULL AND d.width_body_mm IS NULL
        AND d.width_with_mirrors_mm IS NULL) AS legacy_width_undefined,
       (vc.battery_capacity_kwh IS NOT NULL
        AND vc.battery_capacity_gross_kwh IS NULL
        AND vc.battery_capacity_usable_kwh IS NULL) AS legacy_battery_undefined,
       (vc.consumption_cycle = 'not_stated') AS consumption_unqualified,
       (vc.electric_range_cycle = 'not_stated') AS electric_range_unqualified,
       (vc.charge_time_ac_hours IS NOT NULL
        AND (vc.charge_ac_power_kw IS NULL OR vc.charge_ac_soc_from_pct IS NULL
             OR vc.charge_ac_soc_to_pct IS NULL)) AS charge_ac_unqualified,
       (vc.charge_time_dc_minutes IS NOT NULL
        AND (vc.charge_dc_power_kw IS NULL OR vc.charge_dc_soc_from_pct IS NULL
             OR vc.charge_dc_soc_to_pct IS NULL)) AS charge_dc_unqualified,
       ((ec.electrification = 'fuel_cell' OR e.fuel_type = 'hydrogen_fuel_cell')
        AND EXISTS (
          SELECT 1 FROM unnest(ARRAY[
            'hydrogen_tank_capacity_kg', 'hydrogen_tank_count',
            'hydrogen_storage_pressure_bar', 'fuel_cell_power_kw',
            'hydrogen_range_km', 'hydrogen_consumption_kg_per_100km',
            'hydrogen_refuel_time_minutes']) AS hf(field_code)
           WHERE NOT EXISTS (
             SELECT 1 FROM field_provenance p
              WHERE p.entity_type = 'vehicle_configuration' AND p.entity_id = vc.id
                AND p.field_code = hf.field_code AND p.is_active
                AND p.resolution_status IN
                  ('value_verified', 'not_published_by_source', 'not_applicable', 'derived_value'))))
         AS hydrogen_incomplete,
       (vm.body_style = 'pickup' AND EXISTS (
          SELECT 1 FROM unnest(ARRAY[
            'pickup_bed_length_mm', 'pickup_bed_width_mm', 'pickup_bed_height_mm',
            'payload_kg', 'towing_braked_kg', 'towing_unbraked_kg']) AS pf(field_code)
           WHERE NOT EXISTS (
             SELECT 1 FROM field_provenance p
              WHERE p.entity_type IN ('vehicle_configuration', 'dimensions')
                AND p.entity_id IN (vc.id, d.id)
                AND p.field_code = pf.field_code AND p.is_active
                AND p.resolution_status IN
                  ('value_verified', 'not_published_by_source', 'not_applicable', 'derived_value'))))
         AS pickup_incomplete,
       (SELECT count(*)::int FROM car_spec_value_quarantine q
         WHERE q.action = 'unresolved'
           AND ((q.entity_type = 'vehicle_configuration' AND q.entity_id = vc.id)
                OR (q.entity_type = 'vehicle_model' AND q.entity_id = vm.id)
                OR (q.entity_type = 'engine' AND q.entity_id = e.id)
                OR (q.entity_type = 'engine_configuration' AND q.entity_id = ec.id)))
         AS unresolved_canonical_values
  FROM vehicle_configurations vc
  JOIN trims t ON t.id = vc.trim_id
  JOIN production_years py ON py.id = t.production_year_id
  LEFT JOIN generations g ON g.id = py.generation_id
  JOIN vehicle_models vm ON vm.id = COALESCE(g.model_id, py.model_id)
  LEFT JOIN engine_configurations ec ON ec.id = vc.engine_configuration_id
  LEFT JOIN engines e ON e.id = ec.engine_id
  LEFT JOIN dimensions d ON d.vehicle_configuration_id = vc.id;
COMMENT ON VIEW car_spec_unqualified_configurations IS
  'Per-configuration qualification gaps: legacy undefined width/battery, not_stated cycles, charge times without power/SOC, incomplete hydrogen/pickup resolution and unresolved canonical values. Any true flag or unresolved count blocks completeness (0064).';

-- Search reads model aliases (0063 body plus alias matches in model and
-- vehicle hits; Arabic names already arrive through translations).
CREATE OR REPLACE FUNCTION search_catalog(
  p_terms text[],
  p_concepts text[] DEFAULT ARRAY[]::text[],
  p_scope text DEFAULT 'all',
  p_limit int DEFAULT 20
) RETURNS TABLE (
  kind text,
  entity_id uuid,
  title text,
  subtitle text,
  slug text,
  score real,
  total_count bigint
)
  LANGUAGE sql STABLE
  AS $$
  WITH terms AS (
    /* #119: the query's own terms are folded here with the same rule the stored columns
       get, so a caller that reaches this function directly with a raw spelling meets the
       stored text in the same form. LIKE metacharacters are removed here as well, because
       a direct SQL caller does not pass through the API's sanitizeTerm and a term of "%"
       would otherwise match the whole catalogue. */
    SELECT DISTINCT term
    FROM (
      /* Removing a metacharacter leaves the space the dash rule put there: "%_%" folds to
         "% %", loses its "%" and would otherwise stand as one space, which LIKE '% %'
         matches against almost the whole catalogue. So the term is collapsed and trimmed
         again after the removal, and the filter below reads that cleaned value.
         No string literal here carries a backslash: chr(92) builds the metacharacter list
         and [[:space:]] writes whitespace, so the expression does not depend on
         standard_conforming_strings, which a role or a postgresql.conf can change. */
      SELECT btrim(
               regexp_replace(translate(search_normalize(t), '%_' || chr(92), ''), '[[:space:]]+', ' ', 'g')
             ) AS term
      FROM unnest(coalesce(p_terms, ARRAY[]::text[])) AS t
    ) folded
    WHERE term <> ''
  ),
  brand_hits AS (
    SELECT
      'brand'::text AS kind,
      b.id AS entity_id,
      b.name::text AS title,
      m.name::text AS subtitle,
      b.slug::text AS slug,
      max(
        greatest(
          search_match_rank(term.term, search_normalize(b.name || ' ' || b.slug)),
          coalesce((
            SELECT max(search_match_rank(term.term, search_normalize(tr.value)))
            FROM translations tr
            WHERE tr.entity_type = 'brand' AND tr.entity_id = b.id AND tr.locale_code = 'ar'
          ), 0)
        )
      )::real AS score
    FROM brands b
    JOIN manufacturers m ON m.id = b.manufacturer_id
    CROSS JOIN terms term
    WHERE p_scope IN ('all', 'brands')
      AND EXISTS (
        SELECT 1
          FROM production_years apy
          LEFT JOIN generations ag ON ag.id = apy.generation_id
          JOIN vehicle_models avm ON avm.id = COALESCE(ag.model_id, apy.model_id)
          JOIN trims at ON at.production_year_id = apy.id AND at.lifecycle = 'active'
          JOIN vehicle_configurations avc
            ON avc.trim_id = at.id AND avc.lifecycle = 'active'
         WHERE avm.brand_id = b.id
      )
      AND (
        search_normalize(b.name || ' ' || b.slug) LIKE '%' || term.term || '%'
        OR search_normalize(b.name || ' ' || b.slug) % term.term
        OR EXISTS (
          SELECT 1 FROM translations tr
          WHERE tr.entity_type = 'brand' AND tr.entity_id = b.id AND tr.locale_code = 'ar'
            AND (search_normalize(tr.value) LIKE '%' || term.term || '%'
                 OR search_normalize(tr.value) % term.term)
        )
      )
    GROUP BY b.id, b.name, m.name, b.slug
  ),
  model_hits AS (
    SELECT
      'model'::text AS kind,
      vm.id AS entity_id,
      vm.name::text AS title,
      b.name::text AS subtitle,
      vm.slug::text AS slug,
      max(
        greatest(
          search_match_rank(term.term, search_normalize(vm.name || ' ' || vm.slug)),
          coalesce((
            SELECT max(search_match_rank(term.term, search_normalize(tr.value)))
            FROM translations tr
            WHERE tr.entity_type = 'vehicle_model' AND tr.entity_id = vm.id AND tr.locale_code = 'ar'
          ), 0),
          coalesce((
            SELECT max(search_match_rank(term.term, search_normalize(ma.alias_name || ' ' || coalesce(ma.alias_name_ar, ''))))
            FROM model_aliases ma
            WHERE ma.model_id = vm.id AND ma.status = 'active'
          ), 0)
        )
      )::real AS score
    FROM vehicle_models vm
    JOIN brands b ON b.id = vm.brand_id
    CROSS JOIN terms term
    WHERE p_scope IN ('all', 'models')
      AND EXISTS (
        SELECT 1
          FROM production_years apy
          LEFT JOIN generations ag ON ag.id = apy.generation_id
          JOIN vehicle_models avm ON avm.id = COALESCE(ag.model_id, apy.model_id)
          JOIN trims at ON at.production_year_id = apy.id AND at.lifecycle = 'active'
          JOIN vehicle_configurations avc
            ON avc.trim_id = at.id AND avc.lifecycle = 'active'
         WHERE avm.id = vm.id
      )
      AND (
        search_normalize(vm.name || ' ' || vm.slug) LIKE '%' || term.term || '%'
        OR search_normalize(vm.name || ' ' || vm.slug) % term.term
        OR EXISTS (
          SELECT 1 FROM translations tr
          WHERE tr.entity_type = 'vehicle_model' AND tr.entity_id = vm.id AND tr.locale_code = 'ar'
            AND (search_normalize(tr.value) LIKE '%' || term.term || '%'
                 OR search_normalize(tr.value) % term.term)
        )
        OR EXISTS (
          SELECT 1 FROM model_aliases ma
          WHERE ma.model_id = vm.id AND ma.status = 'active'
            AND (search_normalize(ma.alias_name || ' ' || coalesce(ma.alias_name_ar, '')) LIKE '%' || term.term || '%'
                 OR search_normalize(ma.alias_name || ' ' || coalesce(ma.alias_name_ar, '')) % term.term
                 OR ma.normalized_alias = normalize_model_alias(term.term))
        )
      )
    GROUP BY vm.id, vm.name, b.name, vm.slug
  ),
  vehicle_matches AS (
    SELECT
      vc.id AS entity_id,
      b.name::text AS make,
      vm.name::text AS model,
      py.model_year AS model_year,
      t.name::text AS trim,
      vm.slug::text AS slug,
      max(
        greatest(
          search_match_rank(term.term, search_normalize(b.name || ' ' || b.slug)),
          search_match_rank(term.term, search_normalize(vm.name || ' ' || vm.slug)),
          search_match_rank(term.term, search_normalize(t.name)),
          search_match_rank(
            term.term,
            search_normalize(coalesce(tx.name, '') || ' ' || coalesce(tx.type, '') || ' ' || coalesce(dv.name))
          ),
          coalesce((
            SELECT max(search_match_rank(term.term, search_normalize(tr.value)))
            FROM translations tr
            WHERE tr.entity_type IN ('brand', 'vehicle_model', 'trim', 'transmission')
              AND tr.entity_id IN (b.id, vm.id, t.id, tx.id) AND tr.locale_code = 'ar'
          ), 0),
          coalesce((
            SELECT max(search_match_rank(term.term, search_normalize(ma.alias_name || ' ' || coalesce(ma.alias_name_ar, ''))))
            FROM model_aliases ma
            WHERE ma.model_id = vm.id AND ma.status = 'active'
          ), 0)
        )
      )::real AS score
    FROM vehicle_configurations vc
    JOIN trims t ON t.id = vc.trim_id
    JOIN production_years py ON py.id = t.production_year_id
    LEFT JOIN generations g ON g.id = py.generation_id
    JOIN vehicle_models vm ON vm.id = COALESCE(g.model_id, py.model_id)
    JOIN brands b ON b.id = vm.brand_id
    LEFT JOIN transmissions tx ON tx.id = vc.transmission_id
    LEFT JOIN drivetrains dv ON dv.id = vc.drivetrain_id
    CROSS JOIN terms term
    WHERE p_scope IN ('all', 'vehicles')
      AND vc.lifecycle = 'active'
      AND t.lifecycle = 'active'
      AND (
        search_normalize(b.name || ' ' || b.slug) LIKE '%' || term.term || '%'
        OR search_normalize(b.name || ' ' || b.slug) % term.term
        OR search_normalize(vm.name || ' ' || vm.slug) LIKE '%' || term.term || '%'
        OR search_normalize(vm.name || ' ' || vm.slug) % term.term
        OR search_normalize(t.name) LIKE '%' || term.term || '%'
        OR search_normalize(t.name) % term.term
        OR search_normalize(coalesce(tx.name, '') || ' ' || coalesce(tx.type, '') || ' ' || coalesce(dv.name))
             LIKE '%' || term.term || '%'
        OR search_normalize(coalesce(tx.name, '') || ' ' || coalesce(tx.type, '') || ' ' || coalesce(dv.name)) % term.term
        OR EXISTS (
          SELECT 1 FROM model_aliases ma
          WHERE ma.model_id = vm.id AND ma.status = 'active'
            AND (search_normalize(ma.alias_name || ' ' || coalesce(ma.alias_name_ar, '')) LIKE '%' || term.term || '%'
                 OR search_normalize(ma.alias_name || ' ' || coalesce(ma.alias_name_ar, '')) % term.term
                 OR ma.normalized_alias = normalize_model_alias(term.term))
        )
        OR EXISTS (
          SELECT 1 FROM translations tr
          WHERE tr.entity_type IN ('brand', 'vehicle_model', 'trim', 'transmission')
            AND tr.entity_id IN (b.id, vm.id, t.id, tx.id) AND tr.locale_code = 'ar'
            AND (search_normalize(tr.value) LIKE '%' || term.term || '%'
                 OR search_normalize(tr.value) % term.term)
        )
      )
    GROUP BY vc.id, b.id, b.name, b.slug, vm.id, vm.name, vm.slug, py.model_year, t.id, t.name,
             tx.id, tx.name, tx.type, dv.name
  ),
  vehicle_hits AS (
    -- A bare vehicle word ("سيارة", "car") carries no useful term: it means the
    -- whole catalogue, at a score below any real match so a named query wins.
    SELECT 'vehicle'::text AS kind, m.entity_id,
           (m.make || ' ' || m.model)::text AS title,
           (m.model_year::text || ' · ' || m.trim)::text AS subtitle,
           m.slug, m.score
    FROM vehicle_matches m
    UNION ALL
    SELECT 'vehicle'::text, vc.id,
           (b.name || ' ' || vm.name)::text,
           (py.model_year::text || ' · ' || t.name)::text,
           vm.slug::text, 0.40::real
    FROM vehicle_configurations vc
    JOIN trims t ON t.id = vc.trim_id
    JOIN production_years py ON py.id = t.production_year_id
    LEFT JOIN generations g ON g.id = py.generation_id
    JOIN vehicle_models vm ON vm.id = COALESCE(g.model_id, py.model_id)
    JOIN brands b ON b.id = vm.brand_id
    WHERE p_scope IN ('all', 'vehicles')
      AND vc.lifecycle = 'active'
      AND t.lifecycle = 'active'
      AND 'vehicle' = ANY (coalesce(p_concepts, ARRAY[]::text[]))
  ),
  part_matches AS (
    SELECT
      p.id AS entity_id,
      p.name::text AS name,
      pc.name::text AS category,
      p.slug::text AS slug,
      max(
        greatest(
          search_match_rank(term.term, search_normalize(p.name || ' ' || p.slug)),
          coalesce((
            SELECT max(search_match_rank(term.term, search_normalize(tr.value)))
            FROM translations tr
            WHERE tr.entity_type = 'product' AND tr.entity_id = p.id AND tr.locale_code = 'ar'
          ), 0)
        )
      )::real AS score
    FROM products p
    JOIN product_categories pc ON pc.id = p.category_id
    CROSS JOIN terms term
    WHERE p_scope = 'all'
      AND 'part' = ANY (coalesce(p_concepts, ARRAY[]::text[]))
      AND p.status = 'published'
      AND (
        search_normalize(p.name || ' ' || p.slug) LIKE '%' || term.term || '%'
        OR search_normalize(p.name || ' ' || p.slug) % term.term
        OR EXISTS (
          SELECT 1 FROM translations tr
          WHERE tr.entity_type = 'product' AND tr.entity_id = p.id AND tr.locale_code = 'ar'
            AND (search_normalize(tr.value) LIKE '%' || term.term || '%'
                 OR search_normalize(tr.value) % term.term)
        )
      )
    GROUP BY p.id, p.name, pc.name, p.slug
  ),
  part_hits AS (
    SELECT 'part'::text AS kind, m.entity_id, m.name AS title, m.category AS subtitle,
           m.slug, m.score
    FROM part_matches m
    UNION ALL
    -- Like the vehicle word: "قطع غيار" on its own means the parts catalogue.
    SELECT 'part'::text, p.id, p.name::text, pc.name::text, p.slug::text, 0.40::real
    FROM products p
    JOIN product_categories pc ON pc.id = p.category_id
    WHERE p_scope = 'all'
      AND 'part' = ANY (coalesce(p_concepts, ARRAY[]::text[]))
      AND p.status = 'published'
  ),
  hits AS (
    SELECT * FROM brand_hits
    UNION ALL SELECT * FROM model_hits
    UNION ALL SELECT * FROM vehicle_hits
    UNION ALL SELECT * FROM part_hits
  )
  SELECT kind, entity_id, title, subtitle, slug, score, count(*) OVER () AS total_count
  FROM hits
  WHERE score >= 0.3
  ORDER BY score DESC,
           CASE kind WHEN 'brand' THEN 0 WHEN 'model' THEN 1 WHEN 'vehicle' THEN 2 ELSE 3 END,
           title
  LIMIT greatest(coalesce(p_limit, 20), 1)
  $$;

-- Down Migration
-- ---------------------------------------------------------------------------
-- THIS REFUSES RATHER THAN DELETES. If provenance, aliases, relations, a
-- mapped/quarantined legacy value or any new-column value exists, dropping
-- 0064 would delete the only copy of a decision or a figure.
-- ---------------------------------------------------------------------------
LOCK TABLE field_provenance, model_aliases, model_identity_relations,
           car_spec_value_quarantine, vehicle_models, vehicle_configurations,
           dimensions, engines, engine_configurations, transmissions,
           drivetrains IN ACCESS EXCLUSIVE MODE;
DO $$
DECLARE filled int;
BEGIN
  SELECT
    (SELECT count(*) FROM field_provenance)
    + (SELECT count(*) FROM model_aliases)
    + (SELECT count(*) FROM model_identity_relations)
    + (SELECT count(*) FROM car_spec_value_quarantine)
    + (SELECT count(*) FROM vehicle_models
        WHERE body_subtype IS NOT NULL OR other_documented_reason IS NOT NULL)
    + (SELECT count(*) FROM transmissions WHERE transmission_code IS NOT NULL)
    + (SELECT count(*) FROM drivetrains WHERE drivetrain_code IS NOT NULL)
    + (SELECT count(*) FROM engine_configurations
        WHERE power_ps IS NOT NULL OR power_basis IS NOT NULL OR torque_basis IS NOT NULL
           OR torque_front_nm IS NOT NULL OR torque_rear_nm IS NOT NULL)
    + (SELECT count(*) FROM dimensions
        WHERE width_body_mm IS NOT NULL OR width_with_mirrors_mm IS NOT NULL
           OR width_mirrors_state IS NOT NULL OR boot_capacity_l IS NOT NULL
           OR payload_kg IS NOT NULL OR towing_braked_kg IS NOT NULL
           OR towing_unbraked_kg IS NOT NULL OR pickup_bed_length_mm IS NOT NULL
           OR pickup_bed_width_mm IS NOT NULL OR pickup_bed_height_mm IS NOT NULL
           OR approach_angle_deg IS NOT NULL OR departure_angle_deg IS NOT NULL
           OR breakover_angle_deg IS NOT NULL)
    + (SELECT count(*) FROM vehicle_configurations
        WHERE fuel_consumption_km_per_l IS NOT NULL
           OR consumption_cycle IS NOT NULL OR electric_range_cycle IS NOT NULL
           OR battery_capacity_gross_kwh IS NOT NULL
           OR battery_capacity_usable_kwh IS NOT NULL
           OR charge_ac_power_kw IS NOT NULL OR charge_dc_power_kw IS NOT NULL
           OR charge_ac_soc_from_pct IS NOT NULL OR charge_dc_soc_from_pct IS NOT NULL
           OR charging_conditions_note IS NOT NULL
           OR hydrogen_tank_capacity_kg IS NOT NULL OR hydrogen_tank_count IS NOT NULL
           OR hydrogen_storage_pressure_bar IS NOT NULL OR fuel_cell_power_kw IS NOT NULL
           OR hydrogen_range_km IS NOT NULL OR hydrogen_range_cycle IS NOT NULL
           OR hydrogen_consumption_kg_per_100km IS NOT NULL
           OR hydrogen_consumption_cycle IS NOT NULL
           OR hydrogen_refuel_time_minutes IS NOT NULL
           OR hydrogen_refuel_conditions IS NOT NULL
           OR other_documented_reason IS NOT NULL)
    INTO filled;
  IF filled > 0 THEN
    RAISE EXCEPTION '0064 cannot be reversed: % row(s) carry provenance, alias, identity, mapped/quarantined or new-schema data. Decide those rows first; this migration will not delete them', filled
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

DROP VIEW car_spec_unqualified_configurations;
DROP VIEW car_spec_provenance_coverage;
DROP FUNCTION car_spec_resolution_summary(text, uuid, text[]);
CREATE OR REPLACE FUNCTION search_catalog(
  p_terms text[],
  p_concepts text[] DEFAULT ARRAY[]::text[],
  p_scope text DEFAULT 'all',
  p_limit int DEFAULT 20
) RETURNS TABLE (
  kind text,
  entity_id uuid,
  title text,
  subtitle text,
  slug text,
  score real,
  total_count bigint
)
  LANGUAGE sql STABLE
  AS $$
  WITH terms AS (
    /* #119: the query's own terms are folded here with the same rule the stored columns
       get, so a caller that reaches this function directly with a raw spelling meets the
       stored text in the same form. LIKE metacharacters are removed here as well, because
       a direct SQL caller does not pass through the API's sanitizeTerm and a term of "%"
       would otherwise match the whole catalogue. */
    SELECT DISTINCT term
    FROM (
      /* Removing a metacharacter leaves the space the dash rule put there: "%_%" folds to
         "% %", loses its "%" and would otherwise stand as one space, which LIKE '% %'
         matches against almost the whole catalogue. So the term is collapsed and trimmed
         again after the removal, and the filter below reads that cleaned value.
         No string literal here carries a backslash: chr(92) builds the metacharacter list
         and [[:space:]] writes whitespace, so the expression does not depend on
         standard_conforming_strings, which a role or a postgresql.conf can change. */
      SELECT btrim(
               regexp_replace(translate(search_normalize(t), '%_' || chr(92), ''), '[[:space:]]+', ' ', 'g')
             ) AS term
      FROM unnest(coalesce(p_terms, ARRAY[]::text[])) AS t
    ) folded
    WHERE term <> ''
  ),
  brand_hits AS (
    SELECT
      'brand'::text AS kind,
      b.id AS entity_id,
      b.name::text AS title,
      m.name::text AS subtitle,
      b.slug::text AS slug,
      max(
        greatest(
          search_match_rank(term.term, search_normalize(b.name || ' ' || b.slug)),
          coalesce((
            SELECT max(search_match_rank(term.term, search_normalize(tr.value)))
            FROM translations tr
            WHERE tr.entity_type = 'brand' AND tr.entity_id = b.id AND tr.locale_code = 'ar'
          ), 0)
        )
      )::real AS score
    FROM brands b
    JOIN manufacturers m ON m.id = b.manufacturer_id
    CROSS JOIN terms term
    WHERE p_scope IN ('all', 'brands')
      AND EXISTS (
        SELECT 1
          FROM production_years apy
          LEFT JOIN generations ag ON ag.id = apy.generation_id
          JOIN vehicle_models avm ON avm.id = COALESCE(ag.model_id, apy.model_id)
          JOIN trims at ON at.production_year_id = apy.id AND at.lifecycle = 'active'
          JOIN vehicle_configurations avc
            ON avc.trim_id = at.id AND avc.lifecycle = 'active'
         WHERE avm.brand_id = b.id
      )
      AND (
        search_normalize(b.name || ' ' || b.slug) LIKE '%' || term.term || '%'
        OR search_normalize(b.name || ' ' || b.slug) % term.term
        OR EXISTS (
          SELECT 1 FROM translations tr
          WHERE tr.entity_type = 'brand' AND tr.entity_id = b.id AND tr.locale_code = 'ar'
            AND (search_normalize(tr.value) LIKE '%' || term.term || '%'
                 OR search_normalize(tr.value) % term.term)
        )
      )
    GROUP BY b.id, b.name, m.name, b.slug
  ),
  model_hits AS (
    SELECT
      'model'::text AS kind,
      vm.id AS entity_id,
      vm.name::text AS title,
      b.name::text AS subtitle,
      vm.slug::text AS slug,
      max(
        greatest(
          search_match_rank(term.term, search_normalize(vm.name || ' ' || vm.slug)),
          coalesce((
            SELECT max(search_match_rank(term.term, search_normalize(tr.value)))
            FROM translations tr
            WHERE tr.entity_type = 'vehicle_model' AND tr.entity_id = vm.id AND tr.locale_code = 'ar'
          ), 0)
        )
      )::real AS score
    FROM vehicle_models vm
    JOIN brands b ON b.id = vm.brand_id
    CROSS JOIN terms term
    WHERE p_scope IN ('all', 'models')
      AND EXISTS (
        SELECT 1
          FROM production_years apy
          LEFT JOIN generations ag ON ag.id = apy.generation_id
          JOIN vehicle_models avm ON avm.id = COALESCE(ag.model_id, apy.model_id)
          JOIN trims at ON at.production_year_id = apy.id AND at.lifecycle = 'active'
          JOIN vehicle_configurations avc
            ON avc.trim_id = at.id AND avc.lifecycle = 'active'
         WHERE avm.id = vm.id
      )
      AND (
        search_normalize(vm.name || ' ' || vm.slug) LIKE '%' || term.term || '%'
        OR search_normalize(vm.name || ' ' || vm.slug) % term.term
        OR EXISTS (
          SELECT 1 FROM translations tr
          WHERE tr.entity_type = 'vehicle_model' AND tr.entity_id = vm.id AND tr.locale_code = 'ar'
            AND (search_normalize(tr.value) LIKE '%' || term.term || '%'
                 OR search_normalize(tr.value) % term.term)
        )
      )
    GROUP BY vm.id, vm.name, b.name, vm.slug
  ),
  vehicle_matches AS (
    SELECT
      vc.id AS entity_id,
      b.name::text AS make,
      vm.name::text AS model,
      py.model_year AS model_year,
      t.name::text AS trim,
      vm.slug::text AS slug,
      max(
        greatest(
          search_match_rank(term.term, search_normalize(b.name || ' ' || b.slug)),
          search_match_rank(term.term, search_normalize(vm.name || ' ' || vm.slug)),
          search_match_rank(term.term, search_normalize(t.name)),
          search_match_rank(
            term.term,
            search_normalize(coalesce(tx.name, '') || ' ' || coalesce(tx.type, '') || ' ' || coalesce(dv.name))
          ),
          coalesce((
            SELECT max(search_match_rank(term.term, search_normalize(tr.value)))
            FROM translations tr
            WHERE tr.entity_type IN ('brand', 'vehicle_model', 'trim', 'transmission')
              AND tr.entity_id IN (b.id, vm.id, t.id, tx.id) AND tr.locale_code = 'ar'
          ), 0)
        )
      )::real AS score
    FROM vehicle_configurations vc
    JOIN trims t ON t.id = vc.trim_id
    JOIN production_years py ON py.id = t.production_year_id
    LEFT JOIN generations g ON g.id = py.generation_id
    JOIN vehicle_models vm ON vm.id = COALESCE(g.model_id, py.model_id)
    JOIN brands b ON b.id = vm.brand_id
    LEFT JOIN transmissions tx ON tx.id = vc.transmission_id
    LEFT JOIN drivetrains dv ON dv.id = vc.drivetrain_id
    CROSS JOIN terms term
    WHERE p_scope IN ('all', 'vehicles')
      AND vc.lifecycle = 'active'
      AND t.lifecycle = 'active'
      AND (
        search_normalize(b.name || ' ' || b.slug) LIKE '%' || term.term || '%'
        OR search_normalize(b.name || ' ' || b.slug) % term.term
        OR search_normalize(vm.name || ' ' || vm.slug) LIKE '%' || term.term || '%'
        OR search_normalize(vm.name || ' ' || vm.slug) % term.term
        OR search_normalize(t.name) LIKE '%' || term.term || '%'
        OR search_normalize(t.name) % term.term
        OR search_normalize(coalesce(tx.name, '') || ' ' || coalesce(tx.type, '') || ' ' || coalesce(dv.name))
             LIKE '%' || term.term || '%'
        OR search_normalize(coalesce(tx.name, '') || ' ' || coalesce(tx.type, '') || ' ' || coalesce(dv.name)) % term.term
        OR EXISTS (
          SELECT 1 FROM translations tr
          WHERE tr.entity_type IN ('brand', 'vehicle_model', 'trim', 'transmission')
            AND tr.entity_id IN (b.id, vm.id, t.id, tx.id) AND tr.locale_code = 'ar'
            AND (search_normalize(tr.value) LIKE '%' || term.term || '%'
                 OR search_normalize(tr.value) % term.term)
        )
      )
    GROUP BY vc.id, b.id, b.name, b.slug, vm.id, vm.name, vm.slug, py.model_year, t.id, t.name,
             tx.id, tx.name, tx.type, dv.name
  ),
  vehicle_hits AS (
    -- A bare vehicle word ("سيارة", "car") carries no useful term: it means the
    -- whole catalogue, at a score below any real match so a named query wins.
    SELECT 'vehicle'::text AS kind, m.entity_id,
           (m.make || ' ' || m.model)::text AS title,
           (m.model_year::text || ' · ' || m.trim)::text AS subtitle,
           m.slug, m.score
    FROM vehicle_matches m
    UNION ALL
    SELECT 'vehicle'::text, vc.id,
           (b.name || ' ' || vm.name)::text,
           (py.model_year::text || ' · ' || t.name)::text,
           vm.slug::text, 0.40::real
    FROM vehicle_configurations vc
    JOIN trims t ON t.id = vc.trim_id
    JOIN production_years py ON py.id = t.production_year_id
    LEFT JOIN generations g ON g.id = py.generation_id
    JOIN vehicle_models vm ON vm.id = COALESCE(g.model_id, py.model_id)
    JOIN brands b ON b.id = vm.brand_id
    WHERE p_scope IN ('all', 'vehicles')
      AND vc.lifecycle = 'active'
      AND t.lifecycle = 'active'
      AND 'vehicle' = ANY (coalesce(p_concepts, ARRAY[]::text[]))
  ),
  part_matches AS (
    SELECT
      p.id AS entity_id,
      p.name::text AS name,
      pc.name::text AS category,
      p.slug::text AS slug,
      max(
        greatest(
          search_match_rank(term.term, search_normalize(p.name || ' ' || p.slug)),
          coalesce((
            SELECT max(search_match_rank(term.term, search_normalize(tr.value)))
            FROM translations tr
            WHERE tr.entity_type = 'product' AND tr.entity_id = p.id AND tr.locale_code = 'ar'
          ), 0)
        )
      )::real AS score
    FROM products p
    JOIN product_categories pc ON pc.id = p.category_id
    CROSS JOIN terms term
    WHERE p_scope = 'all'
      AND 'part' = ANY (coalesce(p_concepts, ARRAY[]::text[]))
      AND p.status = 'published'
      AND (
        search_normalize(p.name || ' ' || p.slug) LIKE '%' || term.term || '%'
        OR search_normalize(p.name || ' ' || p.slug) % term.term
        OR EXISTS (
          SELECT 1 FROM translations tr
          WHERE tr.entity_type = 'product' AND tr.entity_id = p.id AND tr.locale_code = 'ar'
            AND (search_normalize(tr.value) LIKE '%' || term.term || '%'
                 OR search_normalize(tr.value) % term.term)
        )
      )
    GROUP BY p.id, p.name, pc.name, p.slug
  ),
  part_hits AS (
    SELECT 'part'::text AS kind, m.entity_id, m.name AS title, m.category AS subtitle,
           m.slug, m.score
    FROM part_matches m
    UNION ALL
    -- Like the vehicle word: "قطع غيار" on its own means the parts catalogue.
    SELECT 'part'::text, p.id, p.name::text, pc.name::text, p.slug::text, 0.40::real
    FROM products p
    JOIN product_categories pc ON pc.id = p.category_id
    WHERE p_scope = 'all'
      AND 'part' = ANY (coalesce(p_concepts, ARRAY[]::text[]))
      AND p.status = 'published'
  ),
  hits AS (
    SELECT * FROM brand_hits
    UNION ALL SELECT * FROM model_hits
    UNION ALL SELECT * FROM vehicle_hits
    UNION ALL SELECT * FROM part_hits
  )
  SELECT kind, entity_id, title, subtitle, slug, score, count(*) OVER () AS total_count
  FROM hits
  WHERE score >= 0.3
  ORDER BY score DESC,
           CASE kind WHEN 'brand' THEN 0 WHEN 'model' THEN 1 WHEN 'vehicle' THEN 2 ELSE 3 END,
           title
  LIMIT greatest(coalesce(p_limit, 20), 1)
  $$;
DROP TRIGGER trg_translations_arabic_model_name ON translations;
DROP FUNCTION validate_arabic_model_name();
DROP TRIGGER trg_model_identity_relations_validate ON model_identity_relations;
DROP FUNCTION validate_model_identity_relation();
DROP TRIGGER trg_model_aliases_validate ON model_aliases;
DROP FUNCTION validate_model_alias();
DROP TABLE model_identity_relations;
DROP TABLE model_aliases;
DROP TRIGGER trg_field_provenance_validate ON field_provenance;
DROP FUNCTION validate_field_provenance();
DROP TABLE field_provenance;
DROP TABLE car_spec_value_quarantine;
DROP TRIGGER trg_engine_cfg_powertrain_pair ON engine_configurations;
DROP TRIGGER trg_engines_powertrain_pair ON engines;
DROP FUNCTION validate_powertrain_pair();
DROP FUNCTION car_spec_map_body(text);
DROP FUNCTION normalize_model_alias(text);

ALTER TABLE drivetrains DROP CONSTRAINT ck_drivetrains_code, DROP COLUMN drivetrain_code;
ALTER TABLE transmissions
  DROP CONSTRAINT ck_transmissions_other_documented,
  DROP CONSTRAINT ck_transmissions_code,
  DROP COLUMN other_documented_approved_by,
  DROP COLUMN other_documented_reason,
  DROP COLUMN transmission_code;
ALTER TABLE vehicle_models
  DROP CONSTRAINT ck_vehicle_models_other_documented,
  DROP CONSTRAINT ck_vehicle_models_segment,
  DROP CONSTRAINT ck_vehicle_models_body_subtype,
  DROP CONSTRAINT ck_vehicle_models_body_style,
  DROP COLUMN other_documented_approved_by,
  DROP COLUMN other_documented_reason,
  DROP COLUMN body_subtype;
ALTER TABLE engines DROP CONSTRAINT ck_engines_fuel_type;
ALTER TABLE engine_configurations
  DROP CONSTRAINT ck_engine_cfg_torque_rear,
  DROP CONSTRAINT ck_engine_cfg_torque_front,
  DROP CONSTRAINT ck_engine_cfg_torque_basis,
  DROP CONSTRAINT ck_engine_cfg_power_basis,
  DROP CONSTRAINT ck_engine_cfg_power_ps,
  DROP CONSTRAINT ck_engine_cfg_electrification,
  DROP COLUMN torque_rear_nm,
  DROP COLUMN torque_front_nm,
  DROP COLUMN torque_basis,
  DROP COLUMN power_basis,
  DROP COLUMN power_ps;
ALTER TABLE vehicle_configurations
  DROP CONSTRAINT ck_vcfg_other_documented,
  DROP CONSTRAINT ck_vcfg_airbag_positions,
  DROP CONSTRAINT ck_vcfg_body_style,
  DROP CONSTRAINT ck_vcfg_hydrogen_refuel,
  DROP CONSTRAINT ck_vcfg_hydrogen_consumption_needs_cycle,
  DROP CONSTRAINT ck_vcfg_hydrogen_consumption_cycle,
  DROP CONSTRAINT ck_vcfg_hydrogen_consumption,
  DROP CONSTRAINT ck_vcfg_hydrogen_range_needs_cycle,
  DROP CONSTRAINT ck_vcfg_hydrogen_range_cycle,
  DROP CONSTRAINT ck_vcfg_hydrogen_range,
  DROP CONSTRAINT ck_vcfg_fuel_cell_power,
  DROP CONSTRAINT ck_vcfg_hydrogen_pressure,
  DROP CONSTRAINT ck_vcfg_hydrogen_tank_count,
  DROP CONSTRAINT ck_vcfg_hydrogen_tank,
  DROP CONSTRAINT ck_vcfg_charge_dc_soc,
  DROP CONSTRAINT ck_vcfg_charge_ac_soc,
  DROP CONSTRAINT ck_vcfg_charge_dc_power,
  DROP CONSTRAINT ck_vcfg_charge_ac_power,
  DROP CONSTRAINT ck_vcfg_battery_usable,
  DROP CONSTRAINT ck_vcfg_battery_gross,
  DROP CONSTRAINT ck_vcfg_fuel_consumption_km_l,
  DROP CONSTRAINT ck_vcfg_range_needs_cycle,
  DROP CONSTRAINT ck_vcfg_consumption_needs_cycle,
  DROP CONSTRAINT ck_vcfg_electric_range_cycle,
  DROP CONSTRAINT ck_vcfg_consumption_cycle,
  DROP COLUMN other_documented_approved_by,
  DROP COLUMN other_documented_reason,
  DROP COLUMN hydrogen_refuel_conditions,
  DROP COLUMN hydrogen_refuel_time_minutes,
  DROP COLUMN hydrogen_consumption_cycle,
  DROP COLUMN hydrogen_consumption_kg_per_100km,
  DROP COLUMN hydrogen_range_cycle,
  DROP COLUMN hydrogen_range_km,
  DROP COLUMN fuel_cell_power_kw,
  DROP COLUMN hydrogen_storage_pressure_bar,
  DROP COLUMN hydrogen_tank_count,
  DROP COLUMN hydrogen_tank_capacity_kg,
  DROP COLUMN charging_conditions_note,
  DROP COLUMN charge_dc_soc_to_pct,
  DROP COLUMN charge_dc_soc_from_pct,
  DROP COLUMN charge_dc_power_kw,
  DROP COLUMN charge_ac_soc_to_pct,
  DROP COLUMN charge_ac_soc_from_pct,
  DROP COLUMN charge_ac_power_kw,
  DROP COLUMN battery_capacity_usable_kwh,
  DROP COLUMN battery_capacity_gross_kwh,
  DROP COLUMN electric_range_cycle,
  DROP COLUMN consumption_cycle,
  DROP COLUMN fuel_consumption_km_per_l;
ALTER TABLE dimensions
  DROP CONSTRAINT ck_dimensions_breakover,
  DROP CONSTRAINT ck_dimensions_departure,
  DROP CONSTRAINT ck_dimensions_approach,
  DROP CONSTRAINT ck_dimensions_bed_height,
  DROP CONSTRAINT ck_dimensions_bed_width,
  DROP CONSTRAINT ck_dimensions_bed_length,
  DROP CONSTRAINT ck_dimensions_towing_unbraked,
  DROP CONSTRAINT ck_dimensions_towing_braked,
  DROP CONSTRAINT ck_dimensions_payload,
  DROP CONSTRAINT ck_dimensions_boot,
  DROP CONSTRAINT ck_dimensions_width_mirrors_needs_state,
  DROP CONSTRAINT ck_dimensions_width_mirrors_state,
  DROP CONSTRAINT ck_dimensions_width_mirrors,
  DROP CONSTRAINT ck_dimensions_width_body,
  DROP COLUMN breakover_angle_deg,
  DROP COLUMN departure_angle_deg,
  DROP COLUMN approach_angle_deg,
  DROP COLUMN pickup_bed_height_mm,
  DROP COLUMN pickup_bed_width_mm,
  DROP COLUMN pickup_bed_length_mm,
  DROP COLUMN towing_unbraked_kg,
  DROP COLUMN towing_braked_kg,
  DROP COLUMN payload_kg,
  DROP COLUMN boot_capacity_l,
  DROP COLUMN width_mirrors_state,
  DROP COLUMN width_with_mirrors_mm,
  DROP COLUMN width_body_mm;
