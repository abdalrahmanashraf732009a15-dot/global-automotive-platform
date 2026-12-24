-- Up Migration
-- ---------------------------------------------------------------------------
-- 0051 — an engine's factory code may be unknown, and its identity is internal
--
-- Why: `engines.engine_code` has been NOT NULL since 0001, so a record that states no
-- factory engine code had to be given one before it could be stored, and the importer
-- did exactly that: `shortCode()` built `<slug>-<hash>` out of the record's make, model
-- and engine name and wrote it into `engine_code` (import-cars-pass.mjs, `engine()`).
-- That string is not a code any manufacturer published. It is the record's own identity
-- dressed as an OEM fact, and the local catalogue now holds 110 of them.
--
-- The order is explicit: a code the factory did not publish is NULL — never an empty
-- string, never a generated value, never a placeholder presented as a code. The 45 cars
-- whose engine data is being added state no factory code in any source reviewed for
-- them, so under NOT NULL not one of them could be stored with its engine, its power,
-- its torque and its capacity.
--
-- What:
--   * `engine_code` stops being NOT NULL. NULL says the factory code is unknown.
--   * `ck_engines_engine_code_not_blank` refuses an empty or whitespace-only code. ''
--     is not a code and it is not NULL either: it is the same placeholder the order
--     bans, written shorter.
--   * `import_key` is the importer's own identity for a row: stable, unique, and never
--     an OEM fact. It is what lets a re-import find the row it wrote without asking
--     what the engine code is.
--   * `uq_engine_import_key` makes that identity a database rule. It is a plain unique
--     index on a nullable column, so every row with no key (hand-written, seeded, or
--     imported before this migration) is allowed to carry NULL: PostgreSQL treats two
--     NULLs as distinct in a unique index, and here that is the wanted behaviour, not
--     the problem 0047 had to work around.
--
-- Why the existing index is not enough, stated because it is the trap: `uq_engine_code`
-- (0001) is (manufacturer_id, engine_code), and `manufacturer_id` is NULL on every row
-- the importer writes. A unique index does not treat two NULLs as equal, so for those
-- rows it constrains nothing at all: the fabricated code was the whole identity and no
-- database rule stood behind it. It must not be changed to NULLS NOT DISTINCT either —
-- that would make (NULL, '2.0 TDI') one row for the whole table, and two manufacturers
-- may publish the same code.
--
-- What this does NOT do, stated so it is not read as more than it is:
--   * it does not touch a single row. The fabricated codes stay where they are: the
--     database cannot tell a fabricated code from a published one, because nothing
--     recorded which was which. The importer recognises its own old rows by
--     recomputing the exact string it used to write and clears the code when it adopts
--     one (packages/db/scripts/lib/engine-identity.mjs); rows no record matches keep
--     their code and are reported;
--   * it does not merge engines, and nothing here makes two engines one. Two rows that
--     differ only in capacity, fuel or aspiration stay two rows: deciding they are the
--     same engine is a data decision, and no evidence here supports it;
--   * it does not change the API, the search functions or the display. No reader
--     selects `engine_code` (checked: SUMMARY_COLUMNS in
--     apps/api/src/vehicles/vehicles.service.ts), and no filter or index uses it;
--   * it does not prove anything about production. Applying it to a live database is
--     not shown to be safe by anything in this file.
--
-- Rollback: the down migration refuses while any engine carries a NULL code or an
-- import key, and names the count. Filling a NULL code to make a rollback fit is the
-- invention this migration exists to stop; deciding what those rows are belongs to
-- whoever owns the data.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  blank int;
BEGIN
  /* The blank-code rule cannot be added over rows that already break it, and the
     database cannot repair them without deciding what they meant. Fail closed. */
  SELECT count(*) INTO blank
    FROM engines
   WHERE engine_code IS NOT NULL AND btrim(engine_code) = '';
  IF blank > 0 THEN
    RAISE EXCEPTION '0051 refuses to apply: % engine(s) carry an empty engine_code; decide those rows before the blank-code rule can be added', blank
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

ALTER TABLE engines ALTER COLUMN engine_code DROP NOT NULL;

/* No IF NOT EXISTS: if the column is already there — a divergent branch, a hand change,
   a half-applied run — this migration stops instead of skipping the field and leaving
   two databases that look alike and are not. */
ALTER TABLE engines ADD COLUMN import_key varchar(120);

CREATE UNIQUE INDEX uq_engine_import_key ON engines (import_key);

ALTER TABLE engines
  ADD CONSTRAINT ck_engines_engine_code_not_blank
  CHECK (engine_code IS NULL OR btrim(engine_code) <> '');

COMMENT ON COLUMN engines.engine_code IS
  'The code the manufacturer publishes for this engine, verbatim. NULL when the record states none: never an empty string, never a generated value, never a placeholder (0051).';
COMMENT ON COLUMN engines.import_key IS
  'The importing catalogue''s own stable identity for this row (e.g. cars-pass:<slug>-<16 hex>), derived from the source system and the source record''s make, model and engine name. Not an OEM code and never displayed. NULL on rows no importer wrote (0051).';
COMMENT ON INDEX uq_engine_import_key IS
  'One row per import identity. Plain, not NULLS NOT DISTINCT: a row with no import key is not the same engine as another row with no import key, and PostgreSQL''s default already says so (0051).';
COMMENT ON CONSTRAINT ck_engines_engine_code_not_blank ON engines IS
  'An empty or whitespace-only engine_code is refused: it is a placeholder, not a factory code, and NULL is how "unknown" is said (0051).';

-- Down Migration
-- THIS REFUSES RATHER THAN GUESSES. Putting NOT NULL back needs every row to carry a
-- code; the rows that do not are the point of 0051. Naming the count and stopping is the
-- honest reversal; filling them with a fabricated code is the invention this migration
-- exists to stop. The import keys are dropped, which is a decision to lose the identity
-- every engine row carries: take a copy of (id, import_key) first if it is wanted back.
DO $$
DECLARE
  unknown_code int;
  keyed int;
BEGIN
  SELECT count(*) INTO unknown_code FROM engines WHERE engine_code IS NULL;
  SELECT count(*) INTO keyed FROM engines WHERE import_key IS NOT NULL;
  IF unknown_code > 0 THEN
    RAISE EXCEPTION '0051 cannot be reversed: % engine(s) state no factory code. Decide those rows first; this migration will not invent a code to fit', unknown_code
      USING ERRCODE = 'check_violation';
  END IF;
  IF keyed > 0 THEN
    RAISE EXCEPTION '0051 cannot be reversed: % engine(s) carry an import key. Dropping the column loses that identity; take a copy first', keyed
      USING ERRCODE = 'check_violation';
  END IF;
END $$;

ALTER TABLE engines DROP CONSTRAINT ck_engines_engine_code_not_blank;

DROP INDEX uq_engine_import_key;

ALTER TABLE engines DROP COLUMN import_key;

ALTER TABLE engines ALTER COLUMN engine_code SET NOT NULL;

COMMENT ON COLUMN engines.engine_code IS NULL;
