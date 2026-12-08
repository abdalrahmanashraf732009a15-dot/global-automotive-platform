-- Up Migration
-- ---------------------------------------------------------------------------
-- 0016: a hyphen in a printed name is a space when someone searches.
--
-- The Arabic name columns now hold the name the manufacturer's own Arabic page prints, and
-- those pages hyphenate: نيسان prints أكس-تريل on the UAE vehicles page and إكس-تريل on the
-- Saudi model page, while the Egyptian page titles the same car إكس تريل with a space. 0006
-- and 0008 folded letter variants, diacritics, tatweel, case and whitespace, but not the
-- hyphen, so a shopper typing the Egyptian form searched for "اكس تريل" against a stored
-- "اكس-تريل" and the substring match found nothing. The trigram path does not rescue it:
-- pg_trgm extracts no trigrams from Arabic text on a C-locale database, so `%` is false for
-- every Arabic pair regardless of similarity.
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
