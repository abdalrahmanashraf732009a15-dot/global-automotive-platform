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

-- The two spellings the page must keep apart, on the same row set, so the facets
-- answer can be checked for both of them at once.
UPDATE engines SET fuel_type = 'Petrol' WHERE id IN (SELECT id FROM engines ORDER BY id LIMIT 1);
UPDATE engines SET fuel_type = 'petrol (gasoline)' WHERE id IN (SELECT id FROM engines ORDER BY id OFFSET 1 LIMIT 1);
