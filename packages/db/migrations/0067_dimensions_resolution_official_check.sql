-- Up Migration
-- ---------------------------------------------------------------------------
-- 0067 — dimensions criterion for the 2000 (owner decision via reviewer,
-- 2026-12-31)
--
-- The decision: a documented `not_published_by_source` resolution after a
-- specific official check completes spec filling for that field; no new
-- model batches are created for full-dimensions strictness; the candidate
-- pool (1682 against a need of 1405) is ordered officially-complete first
-- and impossible last with a documented resolution; nothing is invented.
-- Spec filling itself stays with the reviewer; this migration is the schema
-- half only and imports no model, value or batch.
--
-- 0064 already required source, URL, retrieval date and evidence for
-- `not_published_by_source` (ck_field_provenance_sourced), and the
-- completeness checklist additionally requires the checked source, the check
-- date and its scope to be recorded. The scope and the kind of official
-- document checked had no column, so "a specific official check" could not
-- be told apart from a generic look at a page. This migration adds both,
-- requires them on every new or updated `not_published_by_source` record,
-- and refuses a value riding on an unpublished resolution.
--
-- The requirement is NOT VALID, following 0010: rows recorded before this
-- migration may lack the scope, and validating them here would either block
-- the chain on data this file cannot repair or invite inventing a scope
-- after the fact. New and updated rows are enforced immediately, and the
-- dimensions view below counts an undocumented legacy row as unresolved,
-- never as resolved — the honest state until its check is recorded.
--
-- Rollback refuses while any record carries the new evidence: dropping the
-- columns would delete the only copy of what was checked.
-- ---------------------------------------------------------------------------

ALTER TABLE field_provenance
  ADD COLUMN official_check_kind text
    CHECK (official_check_kind IS NULL OR official_check_kind IN (
      'manufacturer_spec_sheet', 'manufacturer_brochure',
      'manufacturer_website', 'owner_manual', 'type_approval',
      'official_price_list', 'other_official_document')),
  ADD COLUMN official_check_scope text
    CHECK (official_check_scope IS NULL
           OR btrim(official_check_scope) <> '');

COMMENT ON COLUMN field_provenance.official_check_kind IS
  'Kind of official document actually checked for a not_published_by_source resolution (0067): manufacturer spec sheet/brochure/website, owner manual, type approval, official price list, or other_official_document named in official_check_scope. NULL on a value record, which carries its source instead.';
COMMENT ON COLUMN field_provenance.official_check_scope IS
  'Scope of the specific official check behind a not_published_by_source resolution (0067): the document/section read, the market/model-year/trim it covers, and that the field is absent from it. Required with official_check_kind; retrieved_at is the check date. A generic page look is not a specific official check.';

ALTER TABLE field_provenance
  ADD CONSTRAINT ck_field_provenance_official_check CHECK (
    resolution_status <> 'not_published_by_source'
    OR (official_check_kind IS NOT NULL
        AND btrim(coalesce(official_check_scope, '')) <> ''))
    NOT VALID,
  ADD CONSTRAINT ck_field_provenance_unpublished_no_value CHECK (
    resolution_status <> 'not_published_by_source'
    OR (canonical_value IS NULL AND raw_value_text IS NULL))
    NOT VALID;

-- Per-configuration dimensions resolution under the 0067 criterion. The
-- eight dimension fields are the checklist section 6 dimension set; legacy
-- width_mm is not one of them and never counts. A field is resolved by a
-- verified value, a declared derivation, a documented not-applicable, or a
-- not_published_by_source record whose official check is fully recorded
-- (source, URL, check date, evidence, kind and scope). Anything else —
-- no record, not_recorded, conflict_open, or an undocumented legacy
-- unpublished row — is unresolved and blocks dimensions completeness.
-- officially_complete means every dimension field carries a verified value:
-- the first tier of the candidate-pool ordering. A configuration can be
-- resolution-complete without being officially complete, and the two are
-- never merged into one number.
CREATE VIEW car_spec_dimensions_resolution AS
WITH dimension_fields(field_code) AS (
  VALUES ('length_mm'), ('width_body_mm'), ('width_with_mirrors_mm'),
         ('height_mm'), ('wheelbase_mm'), ('front_track_mm'),
         ('rear_track_mm'), ('ground_clearance_mm')
),
per_field AS (
  -- One row per (configuration, field): a record may sit on the dimensions
  -- row or on the configuration (0064 allows both), so the two are folded
  -- with bool_or instead of counting a field twice.
  SELECT vc.id AS vehicle_configuration_id,
         f.field_code,
         bool_or(p.resolution_status = 'value_verified')
           AS has_value,
         bool_or(p.resolution_status = 'not_published_by_source'
          AND p.source_id IS NOT NULL
          AND btrim(coalesce(p.source_url, '')) <> ''
          AND p.retrieved_at IS NOT NULL
          AND btrim(coalesce(p.evidence_text, '')) <> ''
          AND p.official_check_kind IS NOT NULL
          AND btrim(coalesce(p.official_check_scope, '')) <> '')
           AS documented_unpublished,
         bool_or(p.resolution_status = 'not_applicable')
           AS has_not_applicable,
         bool_or(p.resolution_status = 'derived_value')
           AS has_derived,
         bool_or(p.resolution_status = 'conflict_open')
           AS has_conflict
    FROM vehicle_configurations vc
    CROSS JOIN dimension_fields f
    LEFT JOIN dimensions d ON d.vehicle_configuration_id = vc.id
    LEFT JOIN field_provenance p
      ON p.is_active
     AND p.field_code = f.field_code
     AND ((p.entity_type = 'dimensions' AND p.entity_id = d.id)
          OR (p.entity_type = 'vehicle_configuration'
              AND p.entity_id = vc.id))
   GROUP BY vc.id, f.field_code
),
classified AS (
  SELECT vehicle_configuration_id,
         coalesce(has_value, false) AS has_value,
         coalesce(documented_unpublished, false)
           AS documented_unpublished,
         coalesce(has_not_applicable, false) AS has_not_applicable,
         coalesce(has_derived, false) AS has_derived,
         -- A conflict blocks even beside a resolved record on the other
         -- entity: the two records disagree about the same field.
         (coalesce(has_conflict, false)
          OR NOT (coalesce(has_value, false)
                  OR coalesce(documented_unpublished, false)
                  OR coalesce(has_not_applicable, false)
                  OR coalesce(has_derived, false))) AS unresolved
    FROM per_field
)
SELECT vehicle_configuration_id,
       count(*)::int AS dimension_fields,
       count(*) FILTER (WHERE has_value)::int AS value_fields,
       count(*) FILTER (WHERE documented_unpublished)::int
         AS not_published_fields,
       count(*) FILTER (WHERE has_not_applicable)::int
         AS not_applicable_fields,
       count(*) FILTER (WHERE has_derived)::int AS derived_fields,
       count(*) FILTER (WHERE unresolved)::int AS unresolved_fields,
       (count(*) FILTER (WHERE has_value) = count(*))
         AS officially_complete,
       (count(*) FILTER (WHERE unresolved) = 0) AS resolution_complete
  FROM classified
 GROUP BY vehicle_configuration_id;

COMMENT ON VIEW car_spec_dimensions_resolution IS
  'Dimensions resolution per configuration under the 0067 owner criterion: a documented not_published_by_source (specific official check: source, URL, check date, evidence, kind, scope) resolves a dimension field exactly as a verified value does for completeness, while officially_complete (every dimension field value_verified) stays separate for candidate-pool ordering. Undocumented or missing records are unresolved; legacy width_mm never counts.';

-- Down Migration
-- Refuses while any record carries official-check evidence: dropping the
-- columns would delete the only copy of what was checked. On a database
-- with no such record the down restores the 0066 shape exactly.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM field_provenance
              WHERE official_check_kind IS NOT NULL
                 OR official_check_scope IS NOT NULL) THEN
    RAISE EXCEPTION
      '0067 rollback refused: field_provenance carries official-check evidence';
  END IF;
END $$;

DROP VIEW car_spec_dimensions_resolution;
ALTER TABLE field_provenance
  DROP CONSTRAINT ck_field_provenance_unpublished_no_value,
  DROP CONSTRAINT ck_field_provenance_official_check,
  DROP COLUMN official_check_scope,
  DROP COLUMN official_check_kind;
