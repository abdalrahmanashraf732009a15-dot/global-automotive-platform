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
-- Whether the trigram path covers for that is a property of the database's locale, and it is
-- the whole of the difference. pg_trgm decides what counts as a word character by asking the
-- database's ctype, so on a C/POSIX-locale database no Arabic letter is alphanumeric:
-- show_trgm() returns nothing for Arabic, `%` is false for every Arabic pair however similar,
-- and the hyphen left the car unreachable. This product does not run on a C locale. Its
-- databases are UTF-8, and CI starts postgres:16, whose image sets LANG=en_US.utf8 and
-- initialises the cluster with it, so the ctype there is en_US.utf8. Under a UTF-8 ctype
-- Arabic letters are word characters, trigrams are extracted and `%` does match Arabic: the
-- hyphen is not a word character either, so the printed and the typed form reduce to the same
-- words and the trigram path finds the car the substring path missed. On the databases this
-- product runs on the trigram path is therefore a second, looser route to the car rather than
-- a dead one, and the fold below decides what ranks first, not only what is found at all.
--
-- tools/ci/check-imported-catalogue.mjs holds the guard: it searches the imported catalogue
-- over HTTP for a misspelled Arabic name that only `%` can match, so a database whose ctype
-- does not see Arabic as word characters fails there instead of quietly losing the path.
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
