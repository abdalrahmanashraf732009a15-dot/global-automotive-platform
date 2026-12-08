-- Up Migration
-- ---------------------------------------------------------------------------
-- 0019: the first launch serves the markets that hold real data: Egypt, the United Arab
-- Emirates and Saudi Arabia.
--
-- Owner decision (2026-12-08), replacing the seven-market scope of 0009. Kuwait, Qatar, Bahrain
-- and Oman stay in the table, so a later import can fill them without a migration, but they are
-- out of the current launch until reliable data exists for each. `in_scope` is the one switch
-- that decides whether a market's cars appear in the catalogue by default: the API lists,
-- counts and facets only rows whose market is in scope, and never mixes one market's rows into
-- another's. A market's rows are not deleted when it is out of scope (Germany and the Middle East
-- rows the dataset already holds, which 0009 also left out of scope, are the same case).
--
-- AE is in scope because the importer has UAE rows (data/batches, Nissan UAE). Whether a
-- market in scope has data right now is still computed from the catalogue, never from this
-- column, so an in-scope market with no rows says so instead of implying coverage.
-- ---------------------------------------------------------------------------

UPDATE "markets" SET "in_scope" = true,
  "notes" = 'In scope for the first launch. Data present from the curated dataset.',
  "updated_at" = now()
 WHERE "code" IN ('EG', 'SA', 'AE');

UPDATE "markets" SET "in_scope" = false,
  "notes" = 'Out of the first launch until reliable data exists for this market. Listed, not served.',
  "updated_at" = now()
 WHERE "code" IN ('KW', 'QA', 'BH', 'OM');

-- Down Migration
UPDATE "markets" SET "in_scope" = true,
  "notes" = 'In scope. Listed only: no catalogue rows yet.',
  "updated_at" = now()
 WHERE "code" IN ('KW', 'QA', 'BH', 'OM');

UPDATE "markets" SET "notes" = CASE "code"
    WHEN 'AE' THEN 'In scope. Listed only: no catalogue rows yet.'
    ELSE 'In scope. Data present from the curated dataset.' END,
  "updated_at" = now()
 WHERE "code" IN ('EG', 'SA', 'AE');
