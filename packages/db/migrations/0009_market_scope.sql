-- Up Migration
-- ---------------------------------------------------------------------------
-- 0009: the seven markets the catalogue serves, and nothing claimed about them.
--
-- The owner's decision (2026-12-08) sets the catalogue scope to Egypt plus the GCC, as one
-- catalogue with a visible market filter: Egypt, Saudi Arabia, the United Arab Emirates,
-- Kuwait, Qatar, Bahrain and Oman. He was explicit that adding the names is not the same as
-- having the data, and that a market with no rows must not look supported.
--
-- Egypt and Saudi Arabia already exist because the imported dataset has rows for them. This
-- migration adds the five GCC markets that have no rows yet, each carrying that fact in its
-- own notes column, so the API can report which markets have real data instead of the
-- interface implying all seven are equal. Nothing here invents a model, a spec or a price
-- for a market: a market row is a name, and the counts are computed from the catalogue.
--
-- Germany and the Middle East rows the dataset already holds stay where they are: they are
-- outside the seven-market scope, and re-labelling them into a country would be exactly the
-- cross-market copying the owner forbade.
-- ---------------------------------------------------------------------------

ALTER TABLE "markets" ADD COLUMN "in_scope" boolean NOT NULL DEFAULT false;

INSERT INTO "markets" ("code", "name", "notes", "in_scope") VALUES
  ('EG', 'Egypt', 'In scope. Data present from the curated dataset.', true),
  ('SA', 'Saudi Arabia', 'In scope. Data present from the curated dataset.', true),
  ('AE', 'United Arab Emirates', 'In scope. Listed only: no catalogue rows yet.', true),
  ('KW', 'Kuwait', 'In scope. Listed only: no catalogue rows yet.', true),
  ('QA', 'Qatar', 'In scope. Listed only: no catalogue rows yet.', true),
  ('BH', 'Bahrain', 'In scope. Listed only: no catalogue rows yet.', true),
  ('OM', 'Oman', 'In scope. Listed only: no catalogue rows yet.', true)
ON CONFLICT ("code") DO UPDATE SET "notes" = EXCLUDED."notes",
  "in_scope" = EXCLUDED."in_scope", "updated_at" = now();

-- Down Migration
ALTER TABLE "markets" DROP COLUMN IF EXISTS "in_scope";
-- The five markets this migration introduced go, but only while nothing in the catalogue
-- refers to them: a market that has grown rows is data, and dropping it would take the rows
-- with it.
DELETE FROM "markets"
 WHERE "code" IN ('AE', 'KW', 'QA', 'BH', 'OM')
   AND NOT EXISTS (SELECT 1 FROM "production_years" py WHERE py."market_id" = "markets"."id");
