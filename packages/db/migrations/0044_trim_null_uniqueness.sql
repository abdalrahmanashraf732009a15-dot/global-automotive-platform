-- Up Migration
-- ---------------------------------------------------------------------------
-- 0044 — one NULL-name trim per production year (import fix §5, order 079)
--
-- Why: `trims.name` became nullable in 0007 so a record that states no trim is
-- imported instead of dropped. `uq_trim_name` (0001) is (production_year_id, name),
-- and a unique index does not treat two NULLs as equal, so nothing stopped a second
-- NULL-name trim for the same production year. The importer's lookup used `name = $2`,
-- which never matches a NULL, so every run inserted another one: a second import of
-- the frozen snapshot against a fresh 0042 database added four cars (MG Cyberster,
-- Renault Duster, Renault Megane, Renault Taliant) and took NULL-name trims from 4
-- to 8. Measured locally, 20 Dec 2026.
--
-- What: a partial unique index that makes "one unnamed trim per production year" a
-- database rule, so the invariant holds under concurrent imports and not only inside
-- the importer's lookup. The lookup itself is a separate change
-- (packages/db/scripts/lib/import-identity.mjs, `IS NOT DISTINCT FROM` plus a retry on
-- unique_violation): the index alone would turn the duplicate into an error, and the
-- lookup alone would leave the rule unenforced for any other writer.
--
-- Pre-check: the index cannot be created over existing duplicates, and merging two
-- trims is a data decision (their configurations, images and parts hang off them).
-- The migration refuses with the count instead of choosing a row to keep.
--
-- What this does NOT do, stated so it is not read as more than it is:
--   - it does not clean an existing duplicate: the pre-check refuses and names the count,
--     and merging two trims is left to whoever owns the data;
--   - it says nothing about a database that already holds duplicates, and applying it to
--     production is not shown to be safe by anything here;
--   - packages/db/tests/trim_null_uniqueness.test.mjs proves that a new duplicate cannot
--     be created on a clean local database. That is the whole claim.
--
-- The pre-check is not a guarantee: it reads the table, and a row can be written between
-- that read and CREATE INDEX. When that happens the index creation fails with 23505 and the
-- migration aborts — migrations run in one transaction, so nothing is left applied. The
-- window is a write during a migration, which is why the importer's own lookup fix is not
-- a substitute for the rule and the rule is not a substitute for the lookup.
--
-- Rollback: DROP INDEX. Nothing else changes shape, so the rollback is exact.
-- ---------------------------------------------------------------------------
DO $$
DECLARE dup integer;
BEGIN
  SELECT count(*) INTO dup FROM (
    SELECT production_year_id
      FROM trims
     WHERE name IS NULL
     GROUP BY production_year_id
    HAVING count(*) > 1
  ) s;
  IF dup > 0 THEN
    RAISE EXCEPTION 'trims: % production year(s) carry more than one NULL-name trim; decide each pair (name one, or merge their configurations) before this migration can apply', dup
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

CREATE UNIQUE INDEX uq_trim_name_null ON trims (production_year_id) WHERE name IS NULL;

COMMENT ON INDEX uq_trim_name_null IS
  'One unnamed trim per production year. uq_trim_name cannot express this because two NULLs are not equal (0044, import fix §5).';

-- Down Migration
DROP INDEX IF EXISTS uq_trim_name_null;
