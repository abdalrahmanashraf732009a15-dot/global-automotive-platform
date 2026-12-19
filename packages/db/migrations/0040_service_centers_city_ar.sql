-- Up Migration
-- 0040 — `service_centers.city_ar` (order 066, WP45b)
--
-- The order asks for a service centre's city in Arabic. `service_centers` has one city
-- column, and `scripts/service-centers/validator.ts` requires that column to be the page's
-- own wording, so it holds what the page prints (`Cairo`, `Giza`, `Alexandria`). An Arabic
-- name cannot go in the same column without either breaking that rule or translating a value
-- the page never wrote, so the Arabic city gets a column of its own.
--
-- What fills it: a page that publishes the city in Arabic. The supervisor's rule is that a
-- value is read, never translated: a row whose page prints the city in English only leaves
-- `city_ar` NULL. Every one of the 43 rows in this package is in that position today — the
-- Kia, Chery, Mitsubishi, BMW and Toyota pages it cites are English — so the column arrives
-- empty and stays empty until a page states the city in Arabic.
--
-- No row is rewritten and nothing is backfilled: a translation is not a reading.
ALTER TABLE service_centers ADD COLUMN city_ar varchar(120);

COMMENT ON COLUMN service_centers.city_ar IS
  'The city as an Arabic-language page prints it (WP45b). NULL when the page a row was read '
  'from publishes the city in another language only: a translation is not a reading.';

-- Down Migration
ALTER TABLE service_centers DROP COLUMN IF EXISTS city_ar;
