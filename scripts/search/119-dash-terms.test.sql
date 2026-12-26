-- #119 — the terms search_catalog() folds, and the wildcards it refuses.
--
-- The database side of the acceptance, on its own: it seeds rows that differ only in how the
-- same name is spelled, asks search_catalog() the same question several ways, and checks the
-- term expression migration 0055 writes in the terms CTE. Everything happens in one transaction
-- that is rolled back at the end, so the database is left as it was found.
--
-- Isolation: this file does not prove the database is disposable. What it carries is a typo guard
-- (it refuses the cluster default databases and a name it cannot recognize as disposable) and an
-- identity precondition (PostgreSQL 16, 0055 applied, its two functions and five indexes present,
-- its row in pgmigrations), and both run before the first statement that writes. A database named
-- *_test on the wrong cluster passes the typo guard, so isolation stays with the reviewer: an
-- endpoint they control, a database created there, and the migration, marker and version they
-- verify themselves. The line below is an example on a controlled cluster, not a statement of
-- isolation:
--
--   createdb gap_119_disposable
--   psql -v ON_ERROR_STOP=1 -v allow_db=gap_119_disposable \
--        "postgresql://localhost/gap_119_disposable" \
--        -f scripts/search/119-dash-terms.test.sql
--
-- Nothing in CI runs this file. It is the isolated test the reviewer runs; if the terms
-- expression in 0055 changes, pg_temp.fold_term below has to change with it.
--
-- The acceptance assertions compare sets of ids, not result counts: the database this runs
-- against may already hold a BMW, and a count would then measure the seed rather than the rule.
--
-- Exit code: 0 when every row of dash_terms_results is passed, 1 otherwise.

\set ON_ERROR_STOP on

-- ---------------------------------------------------------------------------
-- Two checks before anything is written. Neither one proves isolation.
-- ---------------------------------------------------------------------------
\if :{?allow_db}
\else
  DO $no_db$ BEGIN
    RAISE EXCEPTION 'refusing to run: pass -v allow_db=<name of the disposable database>';
  END
  $no_db$;
\endif

SELECT set_config('search119.allow_db', :'allow_db', false);

DO $guard$
DECLARE
  db text := current_database();
  allowed text := coalesce(current_setting('search119.allow_db', true), '');
BEGIN
  IF allowed = '' THEN
    RAISE EXCEPTION 'refusing to run: pass -v allow_db=<name of the disposable database>';
  END IF;
  IF db <> allowed THEN
    RAISE EXCEPTION 'refusing to run: connected to "%", but -v allow_db=%', db, allowed;
  END IF;
  IF db IN ('postgres', 'template0', 'template1') THEN
    RAISE EXCEPTION 'refusing to run against the cluster default database "%"', db;
  END IF;
  IF db !~ '(disposable|scratch|throwaway|sandbox)' AND db !~ '(_tmp|_test)$' THEN
    RAISE EXCEPTION
      'refusing to write: "%" does not look disposable (name must contain disposable, scratch, throwaway or sandbox, or end in _tmp or _test); this is a typo guard, not proof of isolation',
      db;
  END IF;
END
$guard$;

/* The identity precondition: the schema this runs against has to be the one 0055 produced. Any
   mismatch stops the file here, before a fixture row is written. */
DO $identity$
DECLARE
  major int := current_setting('server_version_num')::int / 10000;
  norm text;
  cat text;
  idx int;
  marker int;
BEGIN
  IF major <> 16 THEN
    RAISE EXCEPTION 'refusing to run: this is PostgreSQL % and the test expects 16', version();
  END IF;
  IF to_regclass('pgmigrations') IS NULL THEN
    RAISE EXCEPTION 'refusing to run: no pgmigrations table, this database was not migrated by the project runner';
  END IF;
  SELECT count(*) INTO marker FROM pgmigrations WHERE name LIKE '0055%';
  IF marker <> 1 THEN
    RAISE EXCEPTION 'refusing to run: pgmigrations holds % row(s) for 0055, expected exactly one', marker;
  END IF;
  SELECT pg_get_functiondef('search_normalize(text)'::regprocedure) INTO norm;
  IF norm IS NULL OR position('NFKC' in norm) = 0 THEN
    RAISE EXCEPTION 'refusing to run: search_normalize does not carry the NFKC stage, 0055 is not applied';
  END IF;
  SELECT pg_get_functiondef('search_catalog(text[],text[],text,int)'::regprocedure) INTO cat;
  IF position('chr(92)' in cat) = 0 OR position('[[:space:]]+' in cat) = 0 THEN
    RAISE EXCEPTION 'refusing to run: search_catalog does not carry the 0055 term fold';
  END IF;
  SELECT count(*) INTO idx FROM pg_index WHERE indexrelid::regclass::text ~ 'ix_search_';
  IF idx < 5 THEN
    RAISE EXCEPTION 'refusing to run: % ix_search_ index(es) here, the five 0011 built are expected', idx;
  END IF;
END
$identity$;

BEGIN;

CREATE TEMP TABLE dash_terms_results (
  case_name text,
  expected text,
  got text,
  passed boolean
);

/* The expression 0055 writes in the terms CTE, in one place. */
CREATE OR REPLACE FUNCTION pg_temp.fold_term(t text) RETURNS text
  LANGUAGE sql IMMUTABLE AS $$
    SELECT btrim(
      regexp_replace(translate(search_normalize(t), '%_' || chr(92), ''), '[[:space:]]+', ' ', 'g')
    )
  $$;

/* A wildcard-only input has to fold away to the empty string. Anything else is a term that
   LIKE can match the catalogue with: "_" is in the dash class and becomes a space, so "%_%"
   is "% %" before the removal and one space after it, and LIKE '% %' matches nearly every
   row. */
INSERT INTO dash_terms_results
SELECT name, '', got, got = ''
FROM (
  SELECT v.name, pg_temp.fold_term(v.name) AS got
  FROM (VALUES
    ('%_%'), ('%'), ('_'), (chr(92)), ('%_'), ('_%'), (chr(92) || '%_'),
    ('%%_%%'), ('_ _'), ('% - %')
  ) AS v(name)
) cases;

/* The spellings a reader actually types still fold to the name the catalogue holds. */
INSERT INTO dash_terms_results
SELECT name, expected, pg_temp.fold_term(name), pg_temp.fold_term(name) = expected
FROM (VALUES
  ('بي-ام-دبليو', 'بي ام دبليو'),
  ('بي ام دبليو', 'بي ام دبليو'),
  ('C-Class', 'c class'),
  ('Mercedes-Benz', 'mercedes benz')
) AS v(name, expected);

-- ---------------------------------------------------------------------------
-- Fixture A: two brands that carry the same name, one with the Latin name and one with the
-- Arabic name printed with a dash. In this schema a brand's aliases are rows of
-- `translations` with locale 'ar', which is the column search_catalog() reads, so the spaced
-- Arabic alias of the Latin row and the Latin alias of the Arabic row both live there, and
-- each of the three spellings reaches both rows. Fixed ids, removed by the rollback at the
-- end of this file.
-- ---------------------------------------------------------------------------
INSERT INTO locales (code, name, direction) VALUES ('ar', 'العربية', 'rtl')
  ON CONFLICT (code) DO NOTHING;

INSERT INTO manufacturers (id, name, slug)
VALUES ('00000000-0000-4000-8000-0000000b0001', 'DASH TERMS MFG', 'dash-terms-mfg');

INSERT INTO brands (id, manufacturer_id, name, slug) VALUES
  ('00000000-0000-4000-8000-0000000b0002', '00000000-0000-4000-8000-0000000b0001',
   'BMW', '119-dash-space-fixture'),
  ('00000000-0000-4000-8000-0000000b0003', '00000000-0000-4000-8000-0000000b0001',
   'بي-ام-دبليو', '119-dash-dash-fixture'),
  /* Fixture B: a second brand with an Arabic name only, no Latin alias at all. It is kept
     apart from the three-way contract above and only answers the question below. */
  ('00000000-0000-4000-8000-0000000b0004', '00000000-0000-4000-8000-0000000b0001',
   'داش-تيست', '119-dash-arabic-only-fixture');

INSERT INTO translations (entity_type, entity_id, field, locale_code, value) VALUES
  ('brand', '00000000-0000-4000-8000-0000000b0002', 'name', 'ar', 'بي ام دبليو'),
  ('brand', '00000000-0000-4000-8000-0000000b0003', 'name', 'ar', 'BMW');

/* Every wildcard-only input answers nothing. A term of one space would answer the catalogue
   instead, which is the failure this file exists to catch. */
DO $wildcards$
DECLARE
  input text;
BEGIN
  FOREACH input IN ARRAY ARRAY['%_%', '%', '_', chr(92), '%_', '_%', chr(92) || '%_',
                               '%%_%%', '_ _', '% - %']
  LOOP
    INSERT INTO dash_terms_results
    SELECT format('search_catalog answers nothing for %L', input),
           '0',
           count(*)::text,
           count(*) = 0
    FROM search_catalog(ARRAY[input], ARRAY[]::text[], 'brands', 100);
  END LOOP;
END
$wildcards$;

/* ---------------------------------------------------------------------------
   The acceptance: the Latin spelling, the spaced Arabic spelling and the dashed Arabic
   spelling answer one complete, non-empty, identical set of ids, and both fixture rows
   are inside it.
   --------------------------------------------------------------------------- */

CREATE TEMP VIEW answers AS
  SELECT 'بي-ام-دبليو'::text AS spelling,
         (SELECT array_agg(entity_id ORDER BY entity_id)
            FROM search_catalog(ARRAY['بي-ام-دبليو'], ARRAY[]::text[], 'brands', 100)) AS ids
  UNION ALL
  SELECT 'بي ام دبليو',
         (SELECT array_agg(entity_id ORDER BY entity_id)
            FROM search_catalog(ARRAY['بي ام دبليو'], ARRAY[]::text[], 'brands', 100))
  UNION ALL
  SELECT 'BMW',
         (SELECT array_agg(entity_id ORDER BY entity_id)
            FROM search_catalog(ARRAY['BMW'], ARRAY[]::text[], 'brands', 100));

INSERT INTO dash_terms_results
SELECT 'the dashed and the spaced spelling answer the same ids',
       'same set',
       format('dashed=%s spaced=%s', coalesce(d.ids::text, '(none)'), coalesce(s.ids::text, '(none)')),
       coalesce(d.ids IS NOT DISTINCT FROM s.ids, false)
FROM (SELECT ids FROM answers WHERE spelling = 'بي-ام-دبليو') d,
     (SELECT ids FROM answers WHERE spelling = 'بي ام دبليو') s;

INSERT INTO dash_terms_results
SELECT 'the dashed and the Latin spelling answer the same ids',
       'same set',
       format('dashed=%s latin=%s', coalesce(d.ids::text, '(none)'), coalesce(l.ids::text, '(none)')),
       coalesce(d.ids IS NOT DISTINCT FROM l.ids, false)
FROM (SELECT ids FROM answers WHERE spelling = 'بي-ام-دبليو') d,
     (SELECT ids FROM answers WHERE spelling = 'BMW') l;

INSERT INTO dash_terms_results
SELECT 'every spelling answers a non-empty set',
       'not empty',
       format('dashed=%s spaced=%s latin=%s',
              coalesce(cardinality(d.ids), 0),
              coalesce(cardinality(s.ids), 0),
              coalesce(cardinality(l.ids), 0)),
       coalesce(cardinality(d.ids) > 0 AND cardinality(s.ids) > 0 AND cardinality(l.ids) > 0, false)
FROM (SELECT ids FROM answers WHERE spelling = 'بي-ام-دبليو') d,
     (SELECT ids FROM answers WHERE spelling = 'بي ام دبليو') s,
     (SELECT ids FROM answers WHERE spelling = 'BMW') l;

INSERT INTO dash_terms_results
SELECT 'both fixture rows are members of the set every spelling answers',
       '00000000-0000-4000-8000-0000000b0002, 00000000-0000-4000-8000-0000000b0003',
       format('dashed=%s spaced=%s latin=%s',
              coalesce(d.ids::text, '(none)'),
              coalesce(s.ids::text, '(none)'),
              coalesce(l.ids::text, '(none)')),
       coalesce(
         ARRAY['00000000-0000-4000-8000-0000000b0002',
               '00000000-0000-4000-8000-0000000b0003']::uuid[] <@ d.ids
         AND ARRAY['00000000-0000-4000-8000-0000000b0002',
                   '00000000-0000-4000-8000-0000000b0003']::uuid[] <@ s.ids
         AND ARRAY['00000000-0000-4000-8000-0000000b0002',
                   '00000000-0000-4000-8000-0000000b0003']::uuid[] <@ l.ids,
         false
       )
FROM (SELECT ids FROM answers WHERE spelling = 'بي-ام-دبليو') d,
     (SELECT ids FROM answers WHERE spelling = 'بي ام دبليو') s,
     (SELECT ids FROM answers WHERE spelling = 'BMW') l;

/* Fixture B, kept out of the contract above and asked its own question: a brand whose only
   name is Arabic and stored with a dash is reached by both of its Arabic spellings - that is
   the stored operand being folded, which no query-side change could do - and the Latin query
   does not reach it, so the rule widened the spelling of a name rather than the set of names
   that match. */
INSERT INTO dash_terms_results
SELECT 'an Arabic-only brand stored with a dash is reached by both Arabic spellings, not by BMW',
       'in its two Arabic sets, not in the BMW set',
       format('dashed=%s spaced=%s bmw=%s',
              coalesce(b.dashed::text, '(none)'),
              coalesce(b.spaced::text, '(none)'),
              coalesce(ARRAY['00000000-0000-4000-8000-0000000b0004']::uuid[] <@ l.ids, false)),
       coalesce(
         ARRAY['00000000-0000-4000-8000-0000000b0004']::uuid[] <@ b.dashed
         AND ARRAY['00000000-0000-4000-8000-0000000b0004']::uuid[] <@ b.spaced
         AND NOT (ARRAY['00000000-0000-4000-8000-0000000b0004']::uuid[] <@ l.ids),
         false
       )
FROM (
  SELECT (SELECT array_agg(entity_id ORDER BY entity_id)
            FROM search_catalog(ARRAY['داش-تيست'], ARRAY[]::text[], 'brands', 100)) AS dashed,
         (SELECT array_agg(entity_id ORDER BY entity_id)
            FROM search_catalog(ARRAY['داش تيست'], ARRAY[]::text[], 'brands', 100)) AS spaced
) b,
     (SELECT ids FROM answers WHERE spelling = 'BMW') l;

-- ---------------------------------------------------------------------------
-- The report, then the verdict. Both happen before the rollback, so a failure still prints
-- what it saw.
-- ---------------------------------------------------------------------------
SELECT case_name, expected, got, passed FROM dash_terms_results ORDER BY passed, case_name;

DO $verdict$
DECLARE
  failures int;
  total int;
BEGIN
  SELECT count(*) FILTER (WHERE NOT coalesce(passed, false)), count(*)
    INTO failures, total
    FROM dash_terms_results;
  IF failures > 0 THEN
    RAISE EXCEPTION 'dash terms: % of % case(s) failed', failures, total;
  END IF;
  RAISE NOTICE 'dash terms: all % case(s) passed', total;
END
$verdict$;

ROLLBACK;
