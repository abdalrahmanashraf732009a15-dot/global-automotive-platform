-- Up Migration
-- ---------------------------------------------------------------------------
-- 0055 — the search folds a dash on both operands, in the order's own sequence
--
-- What: two function bodies are replaced and the five trigram indexes are rebuilt.
--
--   1. `search_normalize()` now runs the owner's stage first (order META-A-UNBLOCK
--      part 3, 2026-12-26 08:36) and the folding it already did on that result:
--      NFKC, trim, lowercase, every dash form in the class to a space, whitespace
--      collapsed, then tashkeel/tatweel out, alef/ta-marbuta/alef-maqsura folded,
--      unaccent, lowercase, whitespace collapsed, trimmed. The order's stage has no
--      final trim; the fold that follows ends with one, so the composed result is
--      trimmed. That is stated here rather than left to be discovered.
--   2. `search_catalog()` keeps 0054's signature, body, nullable joins and scope, and
--      changes one thing: the terms it receives are folded with the same rule before
--      they are compared, and LIKE metacharacters are removed there. Without this, a
--      caller that reaches the function directly over SQL still compares a raw
--      hyphenated spelling with a folded stored text.
--
-- Why: the stored side of every catalogue comparison is folded by `search_normalize`,
-- and it kept the dash, so a name stored as "بي ام دبليو" and the same name typed as
-- "بي-ام-دبليو" were two different strings and the hyphenated spelling answered
-- nothing. The query side is folded by the API for HTTP, and by this function for every
-- other caller.
--
-- The class is the order's, exactly: U+002D, U+2010..U+2012, U+2013, U+2014, U+005F -
-- the set the order writes as `[-‐-‒–—_]+`. It is written here as
-- explicit code points with the hyphen last so no pair of members forms a bracket
-- range, which a C-ctype database would read through its collation. Every character is
-- built with `chr()`, so the Up block writes no backslash inside a literal and no
-- `U&`-prefixed string: nothing in it is read through `standard_conforming_strings`. U+2015, U+2212,
-- U+FE58, U+FE63 and U+FF0D are deliberately not in the class; the last three reach it
-- only when NFKC itself folds them (U+FE63 and U+FF0D to U+002D, U+FE58 to U+2014),
-- which is the owner's rule working, not a wider set.
--
-- U+2015 and U+2212 stay outside the class and stay themselves in the result. The one
-- stage that would change them is `unaccent()`, which folds both to U+002D; measured on
-- an isolated PostgreSQL 16.16, that is where they change and nowhere else. The body
-- cuts the text at those two characters, unaccents the pieces between them, and puts the
-- characters back between the pieces exactly as they were. No placeholder character is
-- used anywhere, so an input that contains one is carried through like any other
-- character and nothing an input holds can collide with the rule. The class is not
-- widened, and the API side already leaves both alone.
--
-- Dependencies: `unaccent` and `pg_trgm` (0011), `normalize(text, NFKC)` (PostgreSQL
-- 13+, UTF8 database). If the cluster cannot run `normalize()`, this migration must not
-- be applied: the NFKC step is the owner's first rule and is not optional.
--
-- Rollback: the Down migration restores 0011's `search_normalize` body and 0054's
-- `search_catalog` body verbatim, and rebuilds the same five indexes, so the database
-- returns to exactly the folding, the term handling and the index contents it had
-- before. Both directions run inside the migration's own transaction, so the functions
-- and their indexes are never out of step.
--
-- Cost: no row is written. Both directions read: `REINDEX` reads the whole table and the
-- whole index for each of the five, and while an index is being rebuilt it is exclusively
-- locked, so queries that would use it wait, as do writes to its table. The duration is a
-- function of the table and index size and has not been measured here.
--
-- Tested on: applied on an isolated PostgreSQL 16.16 (local cluster, no production, no
-- secrets) with 0001-0054 applied first: every stage of the new body was read back per
-- code point, and the body was compared against the one it replaces over 36,861 inputs.
-- The plans and the index rebuild are still the reviewer's to measure, and the API suite
-- on the same fixture is the acceptance test.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION search_normalize(input text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$
    WITH folded AS (
      SELECT translate(
               /* The owner's stage, in the order's own sequence: NFKC, trim, lowercase,
                  every dash form in the class to a space, whitespace collapsed. The
                  folding below then runs on its result. Whitespace is written
                  [[:space:]]+ rather than \s+: the class is the same in PostgreSQL's
                  regexp engine, and no literal in this body then carries a backslash. */
               regexp_replace(
                 regexp_replace(
                   regexp_replace(
                     lower(btrim(normalize(input, NFKC))),
                     /* The class, per code point: U+2010, U+2011, U+2012, U+2013, U+2014,
                        U+005F, U+002D. Built with chr() so no literal in this file carries a
                        backslash or a U& prefix, and neither is read through
                        standard_conforming_strings. The hyphen is last, so no pair of members
                        forms a bracket range. */
                     '[' || chr(8208) || chr(8209) || chr(8210) || chr(8211) || chr(8212)
                         || chr(95) || chr(45) || ']+',
                     ' ',
                     'g'
                   ),
                   '[[:space:]]+',
                   ' ',
                   'g'
                 ),
                 '[' || chr(1611) || '-' || chr(1618) || chr(1619) || '-' || chr(1621)
                     || chr(1648) || chr(1600) || ']',
                 '',
                 'g'
               ),
               chr(1571) || chr(1573) || chr(1570) || chr(1649) || chr(1577) || chr(1609),
               chr(1575) || chr(1575) || chr(1575) || chr(1575) || chr(1607) || chr(1610)
             ) AS t
    ),
    /* U+2015 and U+2212 are outside the class and the rule keeps them as they are, but
       unaccent() folds both to U+002D. The text is cut at those two characters, each piece
       between them is unaccented on its own, and the characters themselves are put back
       between the pieces in the order they stood. They are passed through as themselves
       and nothing stands in for them, so a private-use character in the input - or any
       other character - is carried through untouched and no input can collide with this
       rule. unaccent.rules has no rule whose source is longer than one character (1,650
       rules, none multi-character, measured on 16.16), so unaccenting piece by piece is
       the same as unaccenting the whole and only the two cut characters differ. */
    pieces AS (
      SELECT m[1] AS chunk, coalesce(m[2], '') AS sep, o
      FROM folded,
           LATERAL regexp_matches(
             folded.t,
             '([^' || chr(8213) || chr(8722) || ']*)([' || chr(8213) || chr(8722) || ']?)',
             'g'
           ) WITH ORDINALITY AS r(m, o)
    )
    SELECT btrim(regexp_replace(lower(
             (SELECT string_agg(
                       public.unaccent('public.unaccent'::regdictionary, p.chunk) || p.sep,
                       '' ORDER BY p.o)
              FROM pieces p)
           ), '[[:space:]]+', ' ', 'g'))
  $$;
COMMENT ON FUNCTION search_normalize(text) IS
  'Arabic/Latin search folding: the owner rule first (NFKC, trim, lowercase, U+002D/U+2010-U+2012/U+2013/U+2014/U+005F to a space, whitespace collapsed), then tashkeel and tatweel out, alef/ta-marbuta/alef-maqsura folded, unaccent, lowercase, whitespace collapsed and trimmed. U+2015 and U+2212 are outside the class and survive unchanged: the text is cut at them, the pieces are unaccented, and they are put back as they were, with no placeholder character anywhere. Mirrored by ArabicNormalizer.normalize in apps/api/src/search/arabic-normalizer.ts.';
-- 0054's body, with the terms folded before they are compared.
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

-- The index expressions are `search_normalize(...)`, so they keep the old folding
-- until they are rebuilt. Inside this migration's transaction, so the functions and
-- their indexes move together or not at all.
REINDEX INDEX ix_search_brands_doc;
REINDEX INDEX ix_search_vehicle_models_doc;
REINDEX INDEX ix_search_trims_name;
REINDEX INDEX ix_search_products_doc;
REINDEX INDEX ix_search_translations_ar;

-- Down Migration
-- 0054's `search_catalog` body, verbatim, then 0011's `search_normalize` body, verbatim,
-- then the same five indexes rebuilt on the restored folding.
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
REINDEX INDEX ix_search_brands_doc;
REINDEX INDEX ix_search_vehicle_models_doc;
REINDEX INDEX ix_search_trims_name;
REINDEX INDEX ix_search_products_doc;
REINDEX INDEX ix_search_translations_ar;
