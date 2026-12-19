-- Up Migration
-- 0040 — `service_centers.city_ar` (order 066, WP45b)
--
-- The order asks for a service centre's city in Arabic. `service_centers` has one city
-- column, and `scripts/service-centers/validator.ts` requires that column to be the page's
-- own wording, so it holds what the page prints (`Cairo`, `Giza`, `Alexandria`). An Arabic
-- name cannot go in the same column without either breaking that rule or translating a value
-- the page never wrote, so the Arabic city gets a column of its own.
--
-- What fills it: a page that publishes the city in Arabic. The package has 100 rows. The
-- value is a reading, not a translation of the English `city`: `WP45B_CITY_AR` in
-- `scripts/service-centers/wp45b-data.ts` maps each row's city to the Arabic name that an
-- Arabic-language page states, and records which page, with the page's own wording as the
-- quote and the read date. 97 rows carry that value at this revision; the three that do not
-- are named in `scripts/service-centers/README.md` with the reason. The seeder writes
-- `row.cityAr ?? null`, so a row with no Arabic reading is NULL rather than a guess.
--
-- No row is rewritten and nothing is backfilled: a translation is not a reading.
ALTER TABLE service_centers ADD COLUMN city_ar varchar(120);

COMMENT ON COLUMN service_centers.city_ar IS
  'The city as an Arabic-language page prints it (WP45b). NULL when the page a row was read '
  'from publishes the city in another language only: a translation is not a reading.';

-- Down Migration
ALTER TABLE service_centers DROP COLUMN IF EXISTS city_ar;
