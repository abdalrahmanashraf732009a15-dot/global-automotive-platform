-- Up Migration
-- ---------------------------------------------------------------------------
-- 0016: a hyphen in a printed name is a space when someone searches.
--
-- The Arabic name columns now hold the name the manufacturer's own Arabic page prints, and
-- those pages hyphenate: نيسان prints أكس-تريل on the UAE vehicles page and إكس-تريل on the
-- Saudi model page, while the Egyptian page titles the same car إكس تريل with a space. 0006
-- and 0008 folded letter variants, diacritics, tatweel, case and whitespace, but not the
-- hyphen, so a shopper typing the Egyptian form searched for "اكس تريل" against a stored
-- "اكس-تريل" and the substring match found nothing.
--
-- The trigram path cannot be relied on to rescue that either, and whether it can at all
-- depends on the database, not on this schema. pg_trgm asks the ctype locale which
-- characters are alphanumeric: on a database created with the C or POSIX locale it extracts
-- no trigrams from Arabic at all, so `%` is false for every Arabic pair whatever the
-- similarity, while a database created with a UTF-8 locale (en_US.utf8, C.utf8) extracts
-- them and `%` can match. A misspelling is therefore found on one database and silently not
-- found on another, with no error either way. The normalisation below has to work on its
-- own, and the fuzzy path needs the locale to be right: see docs/ops/database-locale.md and
-- the CI check in packages/db/src/test-search-locale.ts.
--
-- The function is IMMUTABLE and backs three GIN trigram indexes, so the indexes are rebuilt
-- here: an index over the old definition would answer with the old normalisation.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION normalize_search(p_text text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT btrim(regexp_replace(
    regexp_replace(
      translate(
        translate(lower(p_text), 'أإآٱىة', 'اااايه'),
        'ًٌٍَُِّْـ', ''
      ),
      '[-–—_]+', ' ', 'g'
    ),
    '\s+', ' ', 'g'))
$$;

COMMENT ON FUNCTION normalize_search(text) IS
  'Search normalisation: case folded, Arabic letter variants folded (أإآٱ -> ا, ى -> ي, ة -> ه), diacritics and tatweel removed, hyphens and dashes read as a space, whitespace collapsed. IMMUTABLE so it can back an index; applied to both the indexed text and the query.';

REINDEX INDEX "ix_brand_name_trgm";
REINDEX INDEX "ix_model_name_trgm";
REINDEX INDEX "ix_trim_name_trgm";

-- Down Migration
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
