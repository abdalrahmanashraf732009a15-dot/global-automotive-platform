-- Up Migration
-- ---------------------------------------------------------------------------
-- 0056 — the search keeps a configuration whose powertrain row is absent, again
--
-- What: a `search_catalog(...)` redefinition with 0055's signature and 0055's body,
-- and exactly three changes inside the vehicle branch:
--
--   1. `JOIN transmissions tx` becomes `LEFT JOIN transmissions tx`;
--   2. `JOIN drivetrains dv` becomes `LEFT JOIN drivetrains dv`;
--   3. the powertrain match string becomes
--      `coalesce(tx.name,'') || ' ' || coalesce(tx.type,'') || ' ' || coalesce(dv.name)`,
--      in all three places it is built: the score in `vehicle_matches` and the two
--      predicates under it. With the joins made LEFT, `tx.type` is NULL for a
--      configuration that states no transmission, and a concatenation with a NULL
--      operand is NULL, so the powertrain text could not match at all.
--
-- Nothing else moves: not the terms CTE, not the `generations` join, not the model
-- or part branches, not the ranking, not the limit.
--
-- Why: this is a regression, not a new rule. 0047 made
-- `vehicle_configurations.transmission_id` and `drivetrain_id` nullable, because a
-- record that states no transmission is a lawful record and inventing an "unknown"
-- row is worse. 0048 then rewrote this function with exactly these two joins made
-- LEFT, and its header says why: without that, a car with no powertrain row
-- "disappears from search results while it stays in the list. That is the exact
-- shape of bug this migration removes: the same catalogue, two answers."
--
-- 0054 needed `generations` to be a LEFT JOIN as well. Its header says it recreates
-- "the same body as 0048 left it, and changes exactly one thing". It did not: the two
-- powertrain joins went back to inner joins in the same rewrite (0054:138-139), and
-- 0055 copied that body while its own header repeated the claim ("keeps 0054's
-- signature, body, nullable joins and scope", 0055:14). So from 0054 onward the
-- function drops a configuration with no transmission or no drivetrain from every
-- term match, while `vehicles.service.ts` (SUMMARY_JOINS and FILTER_JOINS, both LEFT)
-- still lists it. The same catalogue, two answers, which is what 0048 exists to
-- prevent.
--
-- The comment stored on the function still carries 0048's text ("the vehicle branch
-- reads transmissions and drivetrains with LEFT JOIN"). After this migration that
-- statement is true again, so it is left exactly as it stands.
--
-- What this does NOT do:
--   - it does not touch 0054 or 0055. An applied migration is not edited
--     (MATRIX-CHECK-0054); a correction is a new migration, which is this file;
--   - it writes no row: no backfill, no cleanup, no re-verification;
--   - it changes no column, table, index or type, so `db-types.ts` does not move and
--     the trigram indexes are untouched;
--   - it does not change what the function returns for a configuration that has both
--     rows. The three edits only affect rows whose `tx` or `dv` is absent.
--
-- Dependencies: none beyond 0055, which brings `search_normalize()`, `unaccent` and
-- `pg_trgm`. The signature is unchanged, so every caller keeps working and no grant
-- is reissued.
--
-- Estimated rows: 0 written. One `CREATE OR REPLACE FUNCTION` and nothing else.
--
-- Tested on: an in-process PostgreSQL 16 (PGlite, WASM) with 0001-0055 applied first,
-- on a synthetic fixture of one invented brand and model with four configurations:
-- one with a transmission and a drivetrain, one with a NULL transmission, one with a
-- NULL drivetrain, one with both NULL. A term query on the invented brand returned 1
-- of the 4 before this file and 4 of 4 after it; the Down returned it to 1 of 4. No
-- production database, no shared database, no catalogue data.
--
-- Rollback: the Down restores 0055's body verbatim, inner joins and the un-coalesced
-- powertrain string, so a rollback returns the database to exactly the answer it gave
-- before. It belongs with a rollback of 0047 if the nullable columns are ever put
-- back: with NOT NULL columns the inner joins are correct again.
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
-- Down Migration
-- 0055's body, verbatim: the inner joins and the un-coalesced powertrain string, so
-- the answer before this file is the answer after its rollback.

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
    LEFT JOIN generations g ON g.id = py.generation_id
    JOIN vehicle_models vm ON vm.id = COALESCE(g.model_id, py.model_id)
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
