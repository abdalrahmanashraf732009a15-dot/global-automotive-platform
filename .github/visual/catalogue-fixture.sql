-- The isolated run's own catalogue fixture: one BMW.
--
-- This file is applied to the throwaway database the workflow starts, and to no
-- other database. The repository's seed is not touched: the seeded catalogue is
-- copied as it is, and one brand of it is renamed so that a row the seed does not
-- carry exists for the exact-id tests. A rename is used rather than an insert
-- because every column the importer fills has a default or a nullable reference,
-- and a hand-written insert would be a second, unreviewed copy of that contract.
--
-- It runs once, and it fails loudly if the catalogue is empty: a run with no BMW
-- row is not evidence, so it must stop rather than pass on an empty set.
DO $$
DECLARE target uuid;
BEGIN
  SELECT b.id INTO target FROM brands b ORDER BY b.slug LIMIT 1;
  IF target IS NULL THEN
    RAISE EXCEPTION 'the seeded catalogue has no brand to rename: the fixture needs one';
  END IF;
  UPDATE brands SET name = 'BMW', slug = 'bmw' WHERE id = target;
  UPDATE vehicle_models SET name = 'BMW 3 Series', slug = 'bmw-3-series'
   WHERE brand_id = target;
END $$;

-- Stored fuel values are canonical since migration 0064
-- (ck_engines_fuel_type allows only petrol/diesel/hybrid/plug_in_hybrid/
-- electric/hydrogen_fuel_cell), so the fixture must not resurrect the legacy
-- spellings 'Petrol' / 'petrol (gasoline)' in the table: doing so now fails
-- the whole job before any screenshot is taken. The legacy spelling is still
-- exercised where it actually survives — in the URL/filter input
-- (?fuelAny=Petrol), which the API's written fuel map folds to 'petrol' and
-- catalogue-capture.mjs checks end to end.
