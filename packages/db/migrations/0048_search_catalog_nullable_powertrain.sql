-- Up Migration
-- ---------------------------------------------------------------------------
-- 0048 — the catalogue search keeps a car whose powertrain record is absent
--
-- Why: 0047 makes `vehicle_configurations.engine_configuration_id`,
-- `transmission_id` and `drivetrain_id` nullable, because a record that states no
-- transmission is a lawful record and inventing an "unknown" one is worse. The
-- search function from 0011 still joins `transmissions` and `drivetrains` with an
-- inner join inside its vehicle branch, so a car without either would silently
-- disappear from search results while it stays in the list. That is the exact
-- shape of bug this migration removes: the same catalogue, two answers.
--
-- What: `CREATE OR REPLACE FUNCTION search_catalog(...)` with the two joins in
-- the vehicle branch changed to `LEFT JOIN`. Everything else in the body is the
-- 0011 text, character for character, because the migration history is not
-- rewritten: 0011 stays as it was applied, and this file is the only place the
-- new definition exists.
--
-- What stays the same on purpose:
--   - the match condition still reads `tx.name`, `tx.type` and `dv.name`. With a
--     LEFT JOIN those columns are NULL for a car that has no such row, so the
--     term cannot match on a powertrain the record does not state, and the car
--     is still found by its make, model, trim or Arabic name. A search is a
--     match, not a filter: absence of a powertrain is not a reason to hide a car
--     that matched on its name.
--   - the score is unchanged, so an unchanged catalogue ranks the same way.
--   - `GROUP BY` already names `tx.id, tx.name, tx.type, dv.name`, which is
--     valid with a LEFT JOIN.
--
-- What this does NOT do, stated so it is not read as more than it is:
--   - it does not touch `search_match_rank`, `search_normalize` or any index;
--   - it does not change which rows the `vehicles` list returns. The list's own
--     joins are fixed in the API (vehicles.service.ts), not here;
--   - it does not prove anything about production. The evidence for this file is
--     a local run with a NULL powertrain, not a measurement of a live database.
--
-- Rollback: the down migration restores the 0011 body verbatim. It is exact, and
-- it makes a car without a transmission invisible to search again — which is why
-- it belongs with a 0047 rollback, not on its own.
-- ---------------------------------------------------------------------------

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
    SELECT DISTINCT btrim(t) AS term
    FROM unnest(coalesce(p_terms, ARRAY[]::text[])) AS t
    WHERE btrim(t) <> ''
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
            search_normalize(coalesce(tx.name, '') || ' ' || tx.type || ' ' || dv.name)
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
    JOIN generations g ON g.id = py.generation_id
    JOIN vehicle_models vm ON vm.id = g.model_id
    JOIN brands b ON b.id = vm.brand_id
    LEFT JOIN transmissions tx ON tx.id = vc.transmission_id
    LEFT JOIN drivetrains dv ON dv.id = vc.drivetrain_id
    CROSS JOIN terms term
    WHERE p_scope IN ('all', 'vehicles')
      AND (
        search_normalize(b.name || ' ' || b.slug) LIKE '%' || term.term || '%'
        OR search_normalize(b.name || ' ' || b.slug) % term.term
        OR search_normalize(vm.name || ' ' || vm.slug) LIKE '%' || term.term || '%'
        OR search_normalize(vm.name || ' ' || vm.slug) % term.term
        OR search_normalize(t.name) LIKE '%' || term.term || '%'
        OR search_normalize(t.name) % term.term
        OR search_normalize(coalesce(tx.name, '') || ' ' || tx.type || ' ' || dv.name)
             LIKE '%' || term.term || '%'
        OR search_normalize(coalesce(tx.name, '') || ' ' || tx.type || ' ' || dv.name) % term.term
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
    JOIN generations g ON g.id = py.generation_id
    JOIN vehicle_models vm ON vm.id = g.model_id
    JOIN brands b ON b.id = vm.brand_id
    WHERE p_scope IN ('all', 'vehicles') AND 'vehicle' = ANY (coalesce(p_concepts, ARRAY[]::text[]))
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

COMMENT ON FUNCTION search_catalog(text[], text[], text, int) IS
  'Catalogue search over brands, vehicle models, vehicles and (under scope=all, with the part concept) parts. Terms arrive already normalized and synonym-expanded. 0048: the vehicle branch reads transmissions and drivetrains with LEFT JOIN, so a record that states no powertrain is still found by name.';

-- Down Migration
-- The 0011 definition, verbatim. Nothing else changes.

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
    SELECT DISTINCT btrim(t) AS term
    FROM unnest(coalesce(p_terms, ARRAY[]::text[])) AS t
    WHERE btrim(t) <> ''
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
            search_normalize(coalesce(tx.name, '') || ' ' || tx.type || ' ' || dv.name)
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
    JOIN generations g ON g.id = py.generation_id
    JOIN vehicle_models vm ON vm.id = g.model_id
    JOIN brands b ON b.id = vm.brand_id
    JOIN transmissions tx ON tx.id = vc.transmission_id
    JOIN drivetrains dv ON dv.id = vc.drivetrain_id
    CROSS JOIN terms term
    WHERE p_scope IN ('all', 'vehicles')
      AND (
        search_normalize(b.name || ' ' || b.slug) LIKE '%' || term.term || '%'
        OR search_normalize(b.name || ' ' || b.slug) % term.term
        OR search_normalize(vm.name || ' ' || vm.slug) LIKE '%' || term.term || '%'
        OR search_normalize(vm.name || ' ' || vm.slug) % term.term
        OR search_normalize(t.name) LIKE '%' || term.term || '%'
        OR search_normalize(t.name) % term.term
        OR search_normalize(coalesce(tx.name, '') || ' ' || tx.type || ' ' || dv.name)
             LIKE '%' || term.term || '%'
        OR search_normalize(coalesce(tx.name, '') || ' ' || tx.type || ' ' || dv.name) % term.term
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
    JOIN generations g ON g.id = py.generation_id
    JOIN vehicle_models vm ON vm.id = g.model_id
    JOIN brands b ON b.id = vm.brand_id
    WHERE p_scope IN ('all', 'vehicles') AND 'vehicle' = ANY (coalesce(p_concepts, ARRAY[]::text[]))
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
