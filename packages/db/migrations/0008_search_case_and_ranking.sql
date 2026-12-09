-- Up Migration
-- ---------------------------------------------------------------------------
-- 0008: search folds case, and relevance is a score.
--
-- Phase 4 asks for a search that serves the catalogue: by make, by model, by part of a
-- name, case-insensitively, tolerating spacing and common spelling variants, with the
-- filtering done in the backend.
--
-- 0006 normalised Arabic letter variants, diacritics, tatweel and whitespace, but not case,
-- so "corolla" and "Corolla" were different needles against a case-sensitive LIKE. The
-- function now folds case too. It is IMMUTABLE and backs three GIN trigram indexes, so the
-- indexes are rebuilt here: an index over the old definition would answer with the old
-- normalisation.
--
-- A year filter or a year sort also needs an index that starts at the year; the 0006 index
-- leads with market_id, which a year-only query cannot use.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION normalize_search(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT btrim(regexp_replace(
    translate(
      translate(lower(p_text), 'أإآٱىة', 'اااايه'),
      'ًٌٍَُِّْـ', ''
    ),
    '\s+', ' ', 'g'))
$$;

COMMENT ON FUNCTION normalize_search(text) IS
  'Search normalisation: case folded, Arabic letter variants folded (أإآٱ -> ا, ى -> ي, ة -> ه), diacritics and tatweel removed, whitespace collapsed. IMMUTABLE so it can back an index; applied to both the indexed text and the query.';

REINDEX INDEX "ix_brand_name_trgm";
REINDEX INDEX "ix_model_name_trgm";
REINDEX INDEX "ix_trim_name_trgm";

CREATE INDEX "ix_pyear_year" ON "production_years" ("model_year");

-- Down Migration
DROP INDEX IF EXISTS "ix_pyear_year";

CREATE OR REPLACE FUNCTION normalize_search(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT btrim(regexp_replace(
    translate(
      translate(p_text, 'أإآٱىة', 'اااايه'),
      'ًٌٍَُِّْـ', ''
    ),
    '\s+', ' ', 'g'))
$$;

REINDEX INDEX "ix_brand_name_trgm";
REINDEX INDEX "ix_model_name_trgm";
REINDEX INDEX "ix_trim_name_trgm";
