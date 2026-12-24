-- Up Migration
-- ---------------------------------------------------------------------------
-- 0016 - the translation cache (M2 WP22).
--
-- Number: docs/migrations-numbering.md reserves 0016 for WP22 ("translations");
-- order 022 fixed the register and order 016 fixed the rule that a migration
-- arrives with a written plan in the pull request that carries it. The plan is
-- in this file's header and in the pull request body, not in a wiki page.
--
-- What this adds, and why:
--
--   translation_cache - one row per (entity, field, target locale): the English
--     text a catalogue row publishes, the Arabic text the pipeline produced for
--     it, and everything needed to judge that Arabic later: which provider wrote
--     it, which glossary version it was composed against, which tokens the
--     glossary could not translate, which row it was copied from, and the source
--     the English came from.
--
--   The table exists because translating the same sentence twice is the failure
--   mode of a translation pipeline: the same string arrives from forty
--   configurations, and forty slightly different Arabic renderings of it is a
--   catalogue that reads as machine output. `source_hash` is the shared key: a
--   new unit whose text is already translated reuses that translation and records
--   `reused_from` instead of calling a provider again. That only holds if the writer
--   inserts as it goes: the sample upserts one row per unit, so the second configuration
--   carrying "Petrol" sees the first one's row. A writer that batches the whole run and
--   upserts at the end sees an empty table every time and reuses nothing. `uq_translation_cache_unit`
--   makes a re-run of the sample an upsert, not a duplicate.
--
--   Why a cache and not `translations` (0001): `translations` stores a value per
--   entity and field and says nothing about where it came from, which provider
--   wrote it or whether a person read it. A row there is indistinguishable from a
--   hand-typed one. This table is the pipeline's own record, and `translations`
--   stays the published surface a reader queries.
--
-- Sourcing rule (order 012): every row carries `source_id` and
-- `verification_status`, like every other table that asserts something about a
-- vehicle. The English text is not invented here - it is the value the dataset
-- published, and `source_url` / `source_retrieved_at` copy that field's own
-- citation, so a reviewer can walk from an Arabic sentence back to the page.
--
-- What 'verified' means, and why this table refuses it for now: order 012 and
-- D3 make `fn_approve_verified` the only door to 'verified', and that function
-- carries a fixed table list (0012). This table is not on it, and a shipped
-- migration is not edited to add it. Until a later migration widens the door,
-- `ck_translation_cache_verified_needs_the_door` refuses 'verified' outright, so
-- the column cannot become an unguarded second path to a status the rest of the
-- schema only reaches through one function. Machine translation is 'unverified';
-- that is the honest reading of a sentence no person has checked.
--
-- Measured before writing this file, on the schema as it stands at 0014 + 0018 +
-- 0019: `locales` exists and is empty (nothing seeds it), `verification_status` is
-- ('unverified','in_review','verified','rejected','deprecated'), `data_sources.url`
-- is NOT NULL UNIQUE, and `verification_status_audit()` (0010) is the function
-- every table with a status column attaches.
-- ---------------------------------------------------------------------------

-- The two locales the pipeline works between. `locales` is a reference table that
-- nothing has ever seeded, which is why `translations.locale_code` cannot take a
-- row today either. Both rows are facts about languages, not about a vehicle:
-- Arabic is the UI language the design direction fixed, English is the language
-- the sources publish in. ON CONFLICT makes this a no-op on a database that
-- already declares them.
INSERT INTO "locales" ("code", "name", "direction", "is_enabled") VALUES
  ('en', 'English', 'ltr', true),
  ('ar', 'العربية', 'rtl', true)
ON CONFLICT ("code") DO NOTHING;

CREATE TABLE "translation_cache" (
  "id" uuid PRIMARY KEY DEFAULT (gen_random_uuid()),
  -- What was translated: the entity kind, a stable key inside it (the dataset's
  -- own identifier, so a re-import does not orphan the row), and the field name.
  "entity_type" varchar(60) NOT NULL,
  "entity_key" varchar(200) NOT NULL,
  "field" varchar(60) NOT NULL,
  "source_locale" varchar(10) NOT NULL DEFAULT 'en' REFERENCES "locales" ("code") DEFERRABLE,
  "target_locale" varchar(10) NOT NULL REFERENCES "locales" ("code") DEFERRABLE,
  -- The sentence, both sides, and the key that lets two units share one answer.
  "source_text" text NOT NULL,
  "source_hash" char(64) NOT NULL,
  "translated_text" text NOT NULL,
  -- How it was produced, and what to check before showing it.
  "provider" varchar(40) NOT NULL,
  "glossary_version" varchar(40),
  "glossary_hits" smallint NOT NULL DEFAULT 0,
  "untranslated_tokens" text[] NOT NULL DEFAULT '{}',
  "reused_from" uuid REFERENCES "translation_cache" ("id") ON DELETE SET NULL,
  -- Provenance of the English, and the level of the row as a whole.
  "source_id" uuid NOT NULL REFERENCES "data_sources" ("id") DEFERRABLE,
  "source_url" varchar(500),
  "source_retrieved_at" date,
  "verification_status" verification_status NOT NULL DEFAULT 'unverified',
  "verified_by" uuid REFERENCES "users" ("id") DEFERRABLE,
  "verified_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT (now()),
  "updated_at" timestamptz NOT NULL DEFAULT (now()),
  CONSTRAINT "ck_translation_cache_source_text" CHECK (btrim("source_text") <> ''),
  CONSTRAINT "ck_translation_cache_translated_text" CHECK (btrim("translated_text") <> ''),
  CONSTRAINT "ck_translation_cache_entity_key" CHECK (btrim("entity_key") <> ''),
  CONSTRAINT "ck_translation_cache_field" CHECK (btrim("field") <> ''),
  CONSTRAINT "ck_translation_cache_locales_differ" CHECK ("source_locale" <> "target_locale"),
  CONSTRAINT "ck_translation_cache_source_hash" CHECK ("source_hash" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "ck_translation_cache_glossary_hits" CHECK ("glossary_hits" >= 0),
  CONSTRAINT "ck_translation_cache_provider" CHECK (
    "provider" IN ('agent-generated', 'manual', 'glossary', 'google-translate')
  ),
  -- D3: 'verified' is reachable only through fn_approve_verified, which does not
  -- cover this table yet. Refusing it here keeps the one door the one door.
  CONSTRAINT "ck_translation_cache_verified_needs_the_door" CHECK ("verification_status" <> 'verified')
);

COMMENT ON TABLE "translation_cache" IS
  'One row per (entity, field, target locale): the English a catalogue row publishes, the Arabic the WP22 pipeline produced, the provider and glossary version behind it, the tokens left untranslated, and the source the English came from. Read-through key for a shared sentence is source_hash; the unit key is (entity_type, entity_key, field, target_locale). No row here is a published translation: translations (0001) is the surface a reader queries, and a row becomes visible only after a person moves it there.';
COMMENT ON COLUMN "translation_cache"."entity_key" IS
  'Stable identifier inside entity_type. For a vehicle configuration it is <make>/<model>#<position>:<variant name> from the committed dataset, not a database uuid, so re-importing the catalogue does not orphan the row. The position is there because the dataset publishes a few models with two spec blocks under one name.';
COMMENT ON COLUMN "translation_cache"."source_hash" IS
  'sha256 of the trimmed, whitespace-collapsed source_text. Two units with the same sentence share one translation through this column; ix_translation_cache_source_hash serves the lookup.';
COMMENT ON COLUMN "translation_cache"."provider" IS
  'agent-generated = an AI agent wrote the Arabic into the translation memory (memory/en-ar.json), which is what every row of the 200-unit sample is; manual = a person wrote it, which nothing in this repository can claim yet; glossary = composed mechanically from glossary.json, often partial, and it reports the tokens it could not translate; google-translate = the paid Cloud Translation API, which the owner''s no-paid-services rule keeps off unless a key is supplied and explicitly allowed.';
COMMENT ON COLUMN "translation_cache"."untranslated_tokens" IS
  'Tokens the glossary could not translate and that were left in Latin script on purpose rather than invented. Empty means full coverage of the words the pipeline knows; it is not a quality claim about the Arabic.';
COMMENT ON COLUMN "translation_cache"."reused_from" IS
  'The row whose translated_text this one copied because the source_hash matched. Kept so a reviewer can see that forty configurations share one sentence, and can correct all of them from one place.';
COMMENT ON COLUMN "translation_cache"."verification_status" IS
  'unverified until a person reads the Arabic. verified is refused by ck_translation_cache_verified_needs_the_door: fn_approve_verified (0012) does not list this table, and this migration does not edit a shipped migration to add it.';

CREATE UNIQUE INDEX "uq_translation_cache_unit"
  ON "translation_cache" ("entity_type", "entity_key", "field", "target_locale");

CREATE INDEX "ix_translation_cache_source_hash"
  ON "translation_cache" ("source_hash", "target_locale");

CREATE INDEX "ix_translation_cache_status"
  ON "translation_cache" ("verification_status", "target_locale");

CREATE INDEX "ix_translation_cache_source"
  ON "translation_cache" ("source_id");

-- The same status trail every other table with a verification_status carries
-- (0010). It writes nothing for the default 'unverified', which is every row the
-- pipeline inserts, so the sample leaves no audit noise.
CREATE TRIGGER "trg_translation_cache_verification_status_audit"
  AFTER INSERT OR UPDATE OF "verification_status" ON "translation_cache"
  FOR EACH ROW EXECUTE FUNCTION verification_status_audit();

-- Down Migration
DROP TRIGGER "trg_translation_cache_verification_status_audit" ON "translation_cache";
DROP TABLE "translation_cache";
-- The two locales go only when nothing else depends on them: on a database where
-- a translation has been published against them, they stay.
DELETE FROM "locales"
 WHERE "code" IN ('en', 'ar')
   AND NOT EXISTS (SELECT 1 FROM "translations" t WHERE t."locale_code" = "locales"."code");
