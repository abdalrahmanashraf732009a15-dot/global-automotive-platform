-- Up Migration
-- One category per dimension field in car_spec_dimensions_resolution.
-- 0067 counted each category independently across the dimensions and
-- configuration entities, so one field could count twice (category sum 9
-- of 8, refused by the candidate-pool validator) and officially_complete
-- could be true beside an open conflict. Classification is now single,
-- conflict first; no row is rewritten.
CREATE OR REPLACE VIEW car_spec_dimensions_resolution AS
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
  /* One category per field, conflict first: a field carrying a verified
     value on the dimensions row and a documented unpublished record on the
     configuration is one field, not two, and an open conflict beside a
     value is unresolved, never officially complete. Category counts then
     always sum to the eight dimension fields. */
  SELECT vehicle_configuration_id,
         CASE
           WHEN coalesce(has_conflict, false) THEN 'unresolved'
           WHEN coalesce(has_value, false) THEN 'value'
           WHEN coalesce(documented_unpublished, false) THEN 'not_published'
           WHEN coalesce(has_derived, false) THEN 'derived'
           WHEN coalesce(has_not_applicable, false) THEN 'not_applicable'
           ELSE 'unresolved'
         END AS category
    FROM per_field
)
SELECT vehicle_configuration_id,
       count(*)::int AS dimension_fields,
       count(*) FILTER (WHERE category = 'value')::int AS value_fields,
       count(*) FILTER (WHERE category = 'not_published')::int
         AS not_published_fields,
       count(*) FILTER (WHERE category = 'not_applicable')::int
         AS not_applicable_fields,
       count(*) FILTER (WHERE category = 'derived')::int AS derived_fields,
       count(*) FILTER (WHERE category = 'unresolved')::int AS unresolved_fields,
       (count(*) FILTER (WHERE category = 'value') = count(*))
         AS officially_complete,
       (count(*) FILTER (WHERE category = 'unresolved') = 0) AS resolution_complete
  FROM classified
 GROUP BY vehicle_configuration_id;

-- Down Migration
-- Restores the 0067 view body exactly.
CREATE OR REPLACE VIEW car_spec_dimensions_resolution AS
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
