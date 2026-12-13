-- Up Migration
-- ---------------------------------------------------------------------------
-- WP4 of order 007: Arabic-aware catalogue search, PostgreSQL-native.
--
-- No search service, no external index: pg_trgm plus unaccent, one
-- normalization function, one ranking function and one search function. The
-- API folds the query with the same rules in TypeScript
-- (apps/api/src/search/arabic-normalizer.ts), expands the Arabic synonyms there
-- and calls search_catalog(). Nothing else reads this migration.
--
-- Why the synonym dictionary is not in this file: it is a list of words, not a
-- schema object. It lives in the API (arabic-normalizer.ts) where it can be
-- extended and unit-tested without a migration, and it is applied to the query
-- before the database is asked. The database only ever compares the terms it is
-- given against the text it holds.
--
-- Normalization rules. Both sides apply exactly these, in this order, and a test
-- asserts the two agree on the same inputs:
--   1. Arabic diacritics (tashkeel), the hamza marks and tatweel are removed.
--   2. alef with hamza (أ إ آ ٱ) folds to bare alef; ta marbuta (ة) folds to
--      heh (ه); alef maqsura (ى) folds to yeh (ي).
--   3. Latin diacritics are removed by unaccent, so "café" and "cafe" match.
--   4. Case is folded, runs of whitespace collapse to one space, ends trimmed.
-- The Arabic fold runs before unaccent on purpose: a Unicode decomposition
-- would split أ into alef plus a mark and the fold would miss it.
--
-- Arabic names of catalogue entities are read from `translations` (locale 'ar',
-- field 'name', entity_type one of brand, vehicle_model, trim, product). No row
-- of that table exists yet; the search reads it so that an Arabic name added
-- later is findable without touching this function. Nothing in the schema
-- constrains entity_type, so that list is the convention this migration reads.
--
-- One function, not a chain: every index expression below calls search_normalize
-- and nothing else. pg_dump records no dependency between two functions when one
-- body calls the other, so a restore that saw an index call a helper that called
-- search_normalize could replay the index before search_normalize existed and
-- fail (it did, before this shape). The index depends on search_normalize, which
-- is a dependency pg_dump does record.
-- ---------------------------------------------------------------------------

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS unaccent;

-- The one normalization function. See the rule list at the top of the file.
-- unaccent(text) is STABLE, because it looks its dictionary up at call time, so
-- it cannot appear in an index expression on its own; naming the dictionary
-- explicitly, inside a function marked IMMUTABLE, is what makes the expression
-- indexable.
CREATE OR REPLACE FUNCTION search_normalize(input text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$
    SELECT btrim(
      regexp_replace(
        lower(
          public.unaccent(
            'public.unaccent'::regdictionary,
            translate(
              regexp_replace(input, U&'[\064B-\0652\0653-\0655\0670\0640]', '', 'g'),
              U&'\0623\0625\0622\0671\0629\0649',
              U&'\0627\0627\0627\0627\0647\064A'
            )
          )
        ),
        '\s+', ' ', 'g'
      )
    )
  $$;

COMMENT ON FUNCTION search_normalize(text) IS
  'Arabic/Latin search folding: tashkeel and tatweel out, alef/ta-marbuta/alef-maqsura folded, unaccent, lowercase, whitespace collapsed. Mirrored by ArabicNormalizer in apps/api/src/search/arabic-normalizer.ts.';

-- How well one term matches one document. Ordered so the exact hit wins, then a
-- prefix of the document, then a word prefix, then any substring, and only then
-- the trigram similarity that lets a misspelling ("toiota") still find "toyota".
CREATE OR REPLACE FUNCTION search_match_rank(term text, doc text) RETURNS real
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  AS $$
    SELECT CASE
      WHEN doc IS NULL OR doc = '' THEN 0
      WHEN doc = term THEN 1.00
      WHEN doc LIKE term || '%' THEN 0.95
      WHEN doc LIKE '% ' || term || '%' THEN 0.90
      WHEN doc LIKE '%' || term || '%' THEN 0.85
      ELSE similarity(doc, term)
    END::real
  $$;

-- Trigram indexes on the same expressions the search compares. The catalogue is
-- small today (5 vehicles after the seed), so the planner seq-scans these tables
-- and that is correct; the indexes are what keeps the query flat when the
-- catalogue reaches the 300-model target and beyond. Names are prefixed
-- ix_search_ so they cannot collide with the pg_trgm indexes WP1 may add.
CREATE INDEX IF NOT EXISTS ix_search_brands_doc
  ON brands USING gin (search_normalize(name || ' ' || slug) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS ix_search_vehicle_models_doc
  ON vehicle_models USING gin (search_normalize(name || ' ' || slug) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS ix_search_trims_name
  ON trims USING gin (search_normalize(name) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS ix_search_products_doc
  ON products USING gin (search_normalize(name || ' ' || slug) gin_trgm_ops);
CREATE INDEX IF NOT EXISTS ix_search_translations_ar
  ON translations USING gin (search_normalize(value) gin_trgm_ops)
  WHERE locale_code = 'ar';

-- The search itself.
--   p_terms    already-normalized terms, synonyms already expanded by the API
--   p_concepts one of: vehicle (any car), part (any part); a bare "سيارة" or
--              "قطع غيار" carries a concept and no useful term
--   p_scope    all | vehicles | models | brands (parts only under all, and only
--              when the query carries the part concept)
--   p_limit    page size; total_count is the size of the whole match set
--
-- A vehicle's document is its brand, model and trim names plus its
-- transmission name and type and its drivetrain, so a gearbox query has
-- something to read; the Arabic names of a brand, model, trim or transmission
-- are read from `translations` like the rest.
--
-- Rows served: brands, vehicle models and vehicles are read exactly as
-- GET /vehicles serves them (no status filter), so search cannot hide a car the
-- catalogue lists. Products are read only when status = 'published'.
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

COMMENT ON FUNCTION search_catalog(text[], text[], text, int) IS
  'Catalogue search over brands, vehicle models, vehicles and (under scope=all, with the part concept) parts. Terms arrive already normalized and synonym-expanded.';

-- Down Migration
DROP FUNCTION IF EXISTS search_catalog(text[], text[], text, int);
DROP INDEX IF EXISTS ix_search_translations_ar;
DROP INDEX IF EXISTS ix_search_products_doc;
DROP INDEX IF EXISTS ix_search_trims_name;
DROP INDEX IF EXISTS ix_search_vehicle_models_doc;
DROP INDEX IF EXISTS ix_search_brands_doc;
DROP FUNCTION IF EXISTS search_match_rank(text, text);
DROP FUNCTION IF EXISTS search_normalize(text);
-- The extensions go last, and CASCADE because they are shared objects, not
-- objects this migration owns: anything that started using unaccent or pg_trgm
-- after 0011 belongs to that later change and goes with the extension rather
-- than leaving the rollback half-done. Dropped after every function and index
-- above, so on a database that has only this migration nothing is left to
-- cascade to.
DROP EXTENSION IF EXISTS unaccent CASCADE;
DROP EXTENSION IF EXISTS pg_trgm CASCADE;
