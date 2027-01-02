-- Up Migration
-- ---------------------------------------------------------------------------
-- 0063 — the public catalogue serves active trims and configurations only
--
-- Why: 0057 added lifecycle to trims and vehicle_configurations and rebuilt
-- their identity keys partial on active rows, but deliberately changed no read
-- path. Its own header states the remaining condition: a retired row is
-- invisible only once a reader filters on lifecycle. Until now no public
-- reader did, so a superseded or withdrawn configuration (or one under a
-- retired trim category) still appeared in search_catalog, while its source
-- record was free for a replacement. That is two catalogue answers for one
-- identity.
--
-- What: search_catalog keeps 0056's signature and body, with lifecycle added
-- to the vehicle branch and an active-configuration existence condition on
-- brand/model hits. A brand or model whose configurations are all retired is
-- therefore not offered as a catalogue destination. Parts search is unchanged.
--
-- The same migration closes three half-written provenance states left by
-- 0045/0052/0053/0057:
--   * a source-record identity is either absent or a complete, non-blank
--     (source_system, source_record_id) pair, on configurations and trims;
--   * a retrieved_at date names the page/source it was read from, and a
--     recorded source_url is never blank, on trims and generations;
--   * a catalog alias has a non-blank author and never points at itself.
-- These checks write no row and invent no provenance. If an existing database
-- already holds one of those half states, applying 0063 fails closed and the
-- row must be decided explicitly rather than silently normalised.
--
-- Dependencies: 0057 (lifecycle, aliases, trim provenance) and 0056 (the
-- search body preserved here). No column or type changes, so generated
-- db-types.ts does not move.
--
-- Rollback: drops only the checks added here and restores 0056's exact
-- search_catalog body. It deletes no catalogue, alias or provenance row.
-- ---------------------------------------------------------------------------

ALTER TABLE vehicle_configurations
  ADD CONSTRAINT ck_vcfg_source_record_pair CHECK (
    (source_system IS NULL) = (source_record_id IS NULL)
    AND (source_system IS NULL OR (btrim(source_system) <> '' AND btrim(source_record_id) <> ''))
  );

ALTER TABLE trims
  ADD CONSTRAINT ck_trims_source_record_pair CHECK (
    (source_system IS NULL) = (source_record_id IS NULL)
    AND (source_system IS NULL OR (btrim(source_system) <> '' AND btrim(source_record_id) <> ''))
  ),
  ADD CONSTRAINT ck_trims_source_url_nonblank CHECK (
    source_url IS NULL OR btrim(source_url) <> ''
  ),
  ADD CONSTRAINT ck_trims_retrieved_needs_source CHECK (
    retrieved_at IS NULL OR source_url IS NOT NULL OR source_id IS NOT NULL
  );

ALTER TABLE generations
  ADD CONSTRAINT ck_generations_source_url_nonblank CHECK (
    source_url IS NULL OR btrim(source_url) <> ''
  ),
  ADD CONSTRAINT ck_generations_retrieved_needs_source CHECK (
    retrieved_at IS NULL OR source_url IS NOT NULL OR source_id IS NOT NULL
  );

ALTER TABLE catalog_aliases
  ADD CONSTRAINT ck_catalog_aliases_created_by_nonblank CHECK (btrim(created_by) <> ''),
  ADD CONSTRAINT ck_catalog_aliases_not_self CHECK (
    new_kind IS NULL OR new_kind <> old_kind OR new_id <> old_id
  );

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

-- Down Migration
-- ---------------------------------------------------------------------------
-- Restore 0056's search body exactly and remove only 0063's checks. No row is
-- deleted or rewritten in either direction.
-- ---------------------------------------------------------------------------

ALTER TABLE catalog_aliases
  DROP CONSTRAINT ck_catalog_aliases_not_self,
  DROP CONSTRAINT ck_catalog_aliases_created_by_nonblank;

ALTER TABLE generations
  DROP CONSTRAINT ck_generations_retrieved_needs_source,
  DROP CONSTRAINT ck_generations_source_url_nonblank;

ALTER TABLE trims
  DROP CONSTRAINT ck_trims_retrieved_needs_source,
  DROP CONSTRAINT ck_trims_source_url_nonblank,
  DROP CONSTRAINT ck_trims_source_record_pair;

ALTER TABLE vehicle_configurations
  DROP CONSTRAINT ck_vcfg_source_record_pair;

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
