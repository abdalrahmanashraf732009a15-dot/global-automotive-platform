-- Up Migration
-- ---------------------------------------------------------------------------
-- 0021: decision 1 (a value is confirmed only when two independent publishers
-- agree) and decision 2 (a suspect value can be withheld without being deleted),
-- written as schema instead of as policy.
--
-- Numbering. This file is 0021: it follows the chain 0001-0016 (the catalogue
-- branch), 0017, 0018/0019 and 0020. The earlier draft of this migration was
-- numbered 0007 against main's 0001-0005; it is renumbered here rather than
-- fitted into 0006-0020, where the numbers are taken.
--
-- Three sections of the draft are deliberately omitted, because the chain now
-- enforces them and a second copy would be weaker than the first:
--   * section 6, identity_hash on generations, engines, production_years and
--     vehicle_configurations with its four triggers and its copy of
--     assert_spec_block_unique: 0003 already enforces spec-block uniqueness and
--     identity stays where 0003 puts it.
--   * section 5, the spec_absences table and its xor trigger: 0006 already gives
--     every specification a value_state, and its unique index on
--     (vehicle_configuration_id, definition_id) already makes a value and an
--     absence for the same definition impossible.
--   * section 7, trims.is_model_level: 0006 already has trims.trim_kind
--     ('named_trim' / 'model_level').
-- Nothing else from the draft is dropped.
--
-- What this migration is allowed to change: the shape of the truth, never the
-- truth itself. It adds tables, columns, constraints, functions and views. The
-- one data change it makes is the downgrade in step 6, and step 6 records what it
-- downgraded so the down path can put every row back exactly as it was.
--
-- THE OWNER'S RULE, in his words (2026-12-09), and where each sentence lands:
--   1 "A manufacturer, or its official distributor in a market, counts as one
--      publisher when both belong to the same entity or group."
--        -> publishers.group_key is the unit of independence, and
--           prepare_publisher() refuses a distributor whose group differs from
--           its manufacturer's.
--   2 "The second source must be genuinely independent of the first."
--        -> the rule counts DISTINCT publishers.group_key, never pages or hosts.
--   3 "A government body or an accredited database may be used as an independent
--      source, provided the entity and the terms under which its data may be used
--      are documented."
--        -> publishers.kind + the terms columns + ck_publisher_terms_documented,
--           and prepare_publisher() refuses a government or accredited publisher
--           that shares a group with a manufacturer.
--   4 "Data is not confirmed until two independent sources agree."
--        -> assert_spec_verified_by_two_publishers(): a caller cannot write
--           'verified' on its own word, and the database promotes a value to
--           confirmed only when two groups agree and nothing disagrees.
--   5 "When two independent sources are not available, the value is kept in an
--      incomplete-verification state and is never presented as confirmed."
--        -> vehicle_specifications.verification_state ('incomplete'), maintained
--           by the same trigger, plus ck_vspec_confirmed_means_verified.
--   6 "Keep a record for every value: the source, the reference URL, the market,
--      the date accessed, and the verification state."
--        -> spec_source_claims (source, reference_url, market_id, retrieved_at)
--           with NOT NULL on all four, v_spec_verification_record to read them
--           back with the state, and v_spec_values_without_record to list values
--           that still have no record.
--
-- Reading order for a reviewer:
--   1 vocabulary       absence_reason, publication_state, claim_agreement,
--                      publisher_kind, spec_verification_state
--   2 publishers       the registry: who publishes, in which group, on what terms
--   3 sources          data_sources.publisher_id
--   4 claims           spec_source_claims, one row per source per value
--   5 publication      publication_state and verification_state on the value
--   6 downgrade        the rows that claimed verified with no evidence
--   7 rules            the triggers that make the rule true, not advisory
--   8 views            completeness, verification, and the record of every value
-- ---------------------------------------------------------------------------

-- ---------- 1. vocabulary ----------
-- The five reasons from the earlier plan, unchanged. With the absences table
-- gone, a missing value is recorded by vehicle_specifications.value_state (0006),
-- and this type is the vocabulary a withheld value is withheld for. Keeping one
-- closed list means the page speaks the same words whichever way a figure is
-- absent. A sixth value would be a new decision, so the enum is closed on purpose.
CREATE TYPE absence_reason AS ENUM (
   'not_published_by_source',
   'not_recorded',
   'not_applicable',
   'conflicting_sources',
   'source_unavailable'
);

-- A value is published or withheld. Withheld is a state of the row, not a
-- deletion: the row, its source and its review flag all stay.
CREATE TYPE publication_state AS ENUM (
   'published',
   'withheld'
);

-- What a source says about the value it was read for. 'unclear' is for a source
-- that publishes the field in a form the importer cannot compare (a range, a
-- different unit, a figure with a footnote that changes it).
CREATE TYPE claim_agreement AS ENUM (
   'agrees',
   'disagrees',
   'unclear'
);

-- Who a publisher is, because the rule treats them differently. A government
-- body and an accredited database are the two kinds that may stand in as the
-- independent second source, and both carry terms; a distributor is the kind
-- that is the same publisher as its manufacturer.
CREATE TYPE publisher_kind AS ENUM (
   'manufacturer',
   'official_distributor',
   'government_body',
   'accredited_database',
   'independent_publisher'
);

-- The state the owner named in rule 5. 'incomplete' is the one that matters:
-- a figure that exists and is shown, but has not been agreed by a second
-- independent publisher, so it may never be presented as confirmed.
CREATE TYPE spec_verification_state AS ENUM (
   'unverified',
   'incomplete',
   'conflicting',
   'confirmed'
);

COMMENT ON TYPE absence_reason IS
  'Why a value is withheld, or why a specification has no value. A missing value is stored as
vehicle_specifications.value_state (0006); this closed list is the shared vocabulary for both, and a new reason is a
product decision, not an importer choice.';

COMMENT ON TYPE spec_verification_state IS
  'Decision 1, rule 5: unverified (no claim), incomplete (one independent publisher agrees, or a claim exists that
cannot confirm), conflicting (a source disagrees), confirmed (two independent publishers agree). Maintained by
assert_spec_verified_by_two_publishers(), never written by a caller as a shortcut.';

-- ---------- 2. the publisher registry ----------
-- Decision 1 counts publishers, not pages, and it needs two things a URL cannot
-- carry: which organisation published the figure, and whether two organisations
-- are really one. So the publisher is a registered row.
--
-- group_key is the unit of independence. A manufacturer and its official
-- distributor in a market share one group_key, which is how rule 1 is expressed:
-- two pages, two publishers, one publisher for the purpose of verification.
-- publisher_key is the identity of the publishing organisation itself, so the
-- record still says who was read.
--
-- The registry is deliberately small. A source with no registered publisher
-- cannot contribute a claim (see prepare_spec_source_claim), because inventing a
-- publisher from a URL host would silently decide that toyota.com.sa and
-- toyota.com are two publishers, which is exactly the mistake the rule forbids.
CREATE TABLE publishers (
   id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   publisher_key    varchar(120) NOT NULL,
   name             varchar(200) NOT NULL,
   legal_name       varchar(200),
   kind             publisher_kind NOT NULL,
   -- rule 1: the entity or group two publishers must share to count as one
   group_key        varchar(120) NOT NULL,
   group_name       varchar(200),
   -- a distributor names the manufacturer it distributes for, in the same group
   manufacturer_id  uuid REFERENCES publishers(id),
   -- the market the publisher operates in; NULL for a group-level publisher
   market_id        uuid REFERENCES markets(id),
   country_code     char(2),
   -- rule 3: the terms under which this publisher's data may be used
   terms_url        varchar(500),
   terms_summary    text,
   terms_checked_at date,
   terms_checked_by uuid REFERENCES users(id),
   notes            text,
   created_at       timestamptz NOT NULL DEFAULT now(),
   updated_at       timestamptz NOT NULL DEFAULT now(),
   CONSTRAINT uq_publishers_key UNIQUE (publisher_key),
   CONSTRAINT ck_publishers_key_shape CHECK (publisher_key ~ '^[a-z0-9][a-z0-9._-]*$'),
   CONSTRAINT ck_publishers_group_key_shape CHECK (group_key ~ '^[a-z0-9][a-z0-9._-]*$'),
   CONSTRAINT ck_publishers_name CHECK (btrim(name) <> ''),
   CONSTRAINT ck_publishers_distributor_names_its_manufacturer
     CHECK (kind <> 'official_distributor' OR manufacturer_id IS NOT NULL),
   -- rule 3: a government body or an accredited database is usable as an
   -- independent source only when the entity and its terms are documented. The
   -- entity is name/legal_name (both non-blank here and in the trigger); the
   -- terms are these three columns, and they are not optional for these kinds.
   CONSTRAINT ck_publishers_terms_documented
     CHECK (kind NOT IN ('government_body', 'accredited_database')
            OR (btrim(coalesce(terms_url, '')) <> ''
                AND btrim(coalesce(terms_summary, '')) <> ''
                AND terms_checked_at IS NOT NULL))
);

CREATE INDEX ix_publishers_group_key ON publishers (group_key);
CREATE INDEX ix_publishers_kind ON publishers (kind);

COMMENT ON TABLE publishers IS
  'Decision 1: one row per organisation that publishes vehicle data, with the group that makes two publishers one
for verification (rule 1) and, for a government body or accredited database, the documented terms that make it
usable as an independent second source (rule 3).';
COMMENT ON COLUMN publishers.group_key IS
  'The unit of independence. Two publishers with the same group_key count as one publisher under decision 1: a
manufacturer and its official distributor in a market share it, so their two pages cannot confirm each other.';

-- Rule 1 and rule 3, at the only door a publisher can be registered through.
-- A distributor that does not share its manufacturer's group is refused, because
-- accepting it would make one organisation count twice. A government body or an
-- accredited database that shares a manufacturer's group is refused for the same
-- reason in the other direction: it would not be independent of the first source.
CREATE OR REPLACE FUNCTION prepare_publisher() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  m publishers;
BEGIN
  NEW.publisher_key := lower(btrim(NEW.publisher_key));
  NEW.group_key     := lower(btrim(NEW.group_key));
  NEW.name          := btrim(NEW.name);

  IF btrim(coalesce(NEW.legal_name, '')) = '' THEN
    NEW.legal_name := NULL;
  END IF;

  IF NEW.manufacturer_id IS NOT NULL THEN
    SELECT * INTO m FROM publishers WHERE id = NEW.manufacturer_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'publisher "%" names manufacturer % which is not a registered publisher',
        NEW.publisher_key, NEW.manufacturer_id
        USING ERRCODE = 'foreign_key_violation';
    END IF;
    IF NEW.kind <> 'official_distributor' THEN
      RAISE EXCEPTION 'publisher "%" is a % and cannot name a manufacturer; only an official distributor does',
        NEW.publisher_key, NEW.kind
        USING ERRCODE = 'check_violation';
    END IF;
    IF m.kind <> 'manufacturer' THEN
      RAISE EXCEPTION 'publisher "%" names "%" as its manufacturer, but that publisher is a %',
        NEW.publisher_key, m.publisher_key, m.kind
        USING ERRCODE = 'check_violation';
    END IF;
    IF m.group_key <> NEW.group_key THEN
      RAISE EXCEPTION 'publisher "%" is in group "%" but its manufacturer "%" is in group "%": a distributor and its manufacturer count as one publisher, so they share one group',
        NEW.publisher_key, NEW.group_key, m.publisher_key, m.group_key
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF NEW.kind IN ('government_body', 'accredited_database') THEN
    IF btrim(coalesce(NEW.legal_name, '')) = '' THEN
      RAISE EXCEPTION 'publisher "%" is a %: the entity must be documented (legal_name) before it can be used as an independent source',
        NEW.publisher_key, NEW.kind
        USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1
                 FROM publishers p
                WHERE p.group_key = NEW.group_key
                  AND p.kind = 'manufacturer'
                  AND p.id IS DISTINCT FROM NEW.id) THEN
      RAISE EXCEPTION 'publisher "%" is a % and cannot share group "%" with a manufacturer: an independent source must be independent of the first',
        NEW.publisher_key, NEW.kind, NEW.group_key
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END $$;

CREATE TRIGGER trg_prepare_publisher
  BEFORE INSERT OR UPDATE ON publishers
  FOR EACH ROW EXECUTE FUNCTION prepare_publisher();

-- ---------- 3. the source points at its publisher ----------
-- data_sources already holds the URL and the retrieval date. What it could not
-- say is who published it, so the claim below could not be counted by publisher.
ALTER TABLE data_sources ADD COLUMN publisher_id uuid REFERENCES publishers(id);

CREATE INDEX ix_data_sources_publisher_id ON data_sources (publisher_id);

COMMENT ON COLUMN data_sources.publisher_id IS
  'The registered publisher of this source. NULL means the publisher is not recorded, and a source with no publisher
cannot contribute a claim: decision 1 cannot count a publisher it does not know.';

-- ---------- 4. every claim about a value ----------
-- Before this table the only place a source lived was the single source_id on
-- the value, which makes a second source unrepresentable and therefore makes
-- decision 1 unenforceable.
--
-- Rule 6 lives here: every claim carries the source, the reference URL, the
-- market and the date it was accessed, all NOT NULL, so a value cannot be
-- recorded without them. The verification state is on the value it belongs to
-- (step 5) and is read back beside these columns by v_spec_verification_record.
CREATE TABLE spec_source_claims (
   id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
   specification_id       uuid NOT NULL REFERENCES vehicle_specifications(id) ON DELETE CASCADE,
   data_source_id         uuid NOT NULL REFERENCES data_sources(id),
   -- copied from the source's publisher by trigger, so the key used at
   -- verification time stays readable after the registry is edited
   publisher_id           uuid NOT NULL REFERENCES publishers(id),
   publisher_key          varchar(120) NOT NULL,
   publisher_group_key    varchar(120) NOT NULL,
   -- rule 6: the market the figure was published for
   market_id              uuid NOT NULL REFERENCES markets(id),
   -- rule 6: the reference URL, not only the source's home page
   reference_url          varchar(500) NOT NULL,
   -- rule 6: the date the source was accessed
   retrieved_at           date NOT NULL,
   claimed_value_number   numeric(14,4),
   claimed_value_text     text,
   claimed_unit           varchar(20),
   quoted_line            text,
   agreement              claim_agreement NOT NULL,
   recorded_at            timestamptz NOT NULL DEFAULT now(),
   recorded_by            uuid REFERENCES users(id),
   CONSTRAINT ck_spec_claim_one_value
     CHECK ((claimed_value_number IS NOT NULL)::int + (claimed_value_text IS NOT NULL)::int = 1),
   CONSTRAINT ck_spec_claim_quoted_line
     CHECK (quoted_line IS NULL OR btrim(quoted_line) <> ''),
   CONSTRAINT ck_spec_claim_reference_url
     CHECK (reference_url ~* '^https?://[^[:space:]]+$')
);

-- One source states one thing about one value. A source that publishes two
-- different figures for the same field is recorded as two claims only by
-- recording them against two values, which is a data error, not a claim.
CREATE UNIQUE INDEX uq_spec_claim_source ON spec_source_claims (specification_id, data_source_id);
CREATE INDEX ix_spec_claim_publishers
  ON spec_source_claims (specification_id, agreement, publisher_group_key);

COMMENT ON TABLE spec_source_claims IS
  'Decision 1, rule 6: every source read for a value, with the reference URL, the market, the date it was accessed
and whether it agrees with the stored value. The rule counts the distinct publisher_group_key values with
agreement = agrees here, and nothing else.';

-- ---------- 5. publication state and verification state on the value ----------
-- Decision 2 needs a state that means "stored but not shown". Withheld rows keep
-- their source, their flag and their review file; the public read path added in
-- Phase 4 is what hides them, and the views below are what count them.
-- This is separate from 0006's value_state: value_state says whether a figure is
-- known, publication_state says whether a known figure is shown.
--
-- verification_state is rule 5's state, stored rather than derived at read time so
-- no reader has to remember the rule: 'incomplete' means one independent publisher
-- agrees and the value may not be presented as confirmed.
ALTER TABLE vehicle_specifications
  ADD COLUMN publication_state     publication_state NOT NULL DEFAULT 'published',
  ADD COLUMN withheld_reason       absence_reason,
  ADD COLUMN withheld_review_flag varchar(60),
  ADD COLUMN withheld_at           timestamptz,
  ADD COLUMN verified_at           timestamptz,
  ADD COLUMN verification_state    spec_verification_state NOT NULL DEFAULT 'unverified';

-- the read path that shows a catalogue page: published values of one configuration
CREATE INDEX ix_vspec_published ON vehicle_specifications (vehicle_configuration_id)
  WHERE publication_state = 'published';
CREATE INDEX ix_vspec_verification_state ON vehicle_specifications (verification_state);

COMMENT ON COLUMN vehicle_specifications.publication_state IS
  'Decision 2: withheld values stay in the row and in the review file, and the public read path filters them out.
Withholding requires a reason and the review flag that put it there.';
COMMENT ON COLUMN vehicle_specifications.verified_at IS
  'Set by the database when the two-publisher rule passes, never by the caller. Cleared when the row stops being
verified.';
COMMENT ON COLUMN vehicle_specifications.verification_state IS
  'Rule 5: unverified / incomplete / conflicting / confirmed, maintained from the claims by
assert_spec_verified_by_two_publishers(). A value in "incomplete" is stored and shown but is never presented as
confirmed.';

-- ---------- 6. rows that claimed verified with no evidence ----------
-- The seeder wrote verification_status = 'verified' as a literal. Under decision
-- 1 those rows are unverified: there is no claim behind any of them. The rows are
-- downgraded, not deleted, and the ids are recorded here so the down path can put
-- each one back exactly as it was.
--
-- This runs before the triggers exist, because the rule would refuse the
-- downgrade it is meant to make.
CREATE TABLE spec_verification_downgrades (
   specification_id uuid PRIMARY KEY REFERENCES vehicle_specifications(id) ON DELETE CASCADE,
   previous_status verification_status NOT NULL,
   downgraded_at   timestamptz NOT NULL DEFAULT now(),
   reason          text NOT NULL DEFAULT 'decision 1: verified with no source claim recorded'
);

INSERT INTO spec_verification_downgrades (specification_id, previous_status, reason)
SELECT s.id, s.verification_status, 'decision 1: verified with no source claim recorded'
  FROM vehicle_specifications s
 WHERE s.verification_status = 'verified';

UPDATE vehicle_specifications
   SET verification_status = 'unverified',
       verification_state  = 'unverified',
       verified_at         = NULL
 WHERE verification_status = 'verified';

COMMENT ON TABLE spec_verification_downgrades IS
  'Rows this migration changed from verified to unverified, and what they were. The down path restores from this
table, then drops it, so 0021 reverses to the exact prior state.';

-- Decision 1 reaches the row a visitor actually sees. The catalogue card reads
-- vehicle_configurations.verification_status, not the value rows, so a configuration that
-- claimed verified would present a one-source car as confirmed even after every value under it
-- was downgraded above. Until a rule computes a configuration's state from its values (all of
-- them confirmed? most of them? the owner has not set that rule), the only state a configuration
-- may hold is 'unverified'; this takes the claim away and records what it was.
CREATE TABLE configuration_verification_downgrades (
   configuration_id uuid PRIMARY KEY REFERENCES vehicle_configurations(id) ON DELETE CASCADE,
   previous_status  verification_status NOT NULL,
   downgraded_at    timestamptz NOT NULL DEFAULT now(),
   reason           text NOT NULL DEFAULT 'decision 1: a configuration state computed from nothing'
);

INSERT INTO configuration_verification_downgrades (configuration_id, previous_status)
SELECT c.id, c.verification_status
  FROM vehicle_configurations c
 WHERE c.verification_status = 'verified';

UPDATE vehicle_configurations
   SET verification_status = 'unverified'
 WHERE verification_status = 'verified';

COMMENT ON TABLE configuration_verification_downgrades IS
  'Configurations this migration changed from verified to unverified, and what they were. The down path restores from
this table, then drops it.';

-- ---------- 5b. the checks that hold the two states together ----------
ALTER TABLE vehicle_specifications ADD CONSTRAINT ck_vspec_withheld_needs_a_reason
  CHECK (publication_state <> 'withheld'
         OR (withheld_reason IS NOT NULL
             AND withheld_review_flag IS NOT NULL
             AND btrim(withheld_review_flag) <> ''));

ALTER TABLE vehicle_specifications ADD CONSTRAINT ck_vspec_published_carries_no_withhold
  CHECK (publication_state = 'withheld'
         OR (withheld_reason IS NULL AND withheld_review_flag IS NULL AND withheld_at IS NULL));

-- rule 4 and rule 5 cannot drift apart: a value is 'confirmed' if and only if it
-- is 'verified', and a confirmed value carries the timestamp the database stamped.
ALTER TABLE vehicle_specifications ADD CONSTRAINT ck_vspec_confirmed_means_verified
  CHECK ((verification_status = 'verified') = (verification_state = 'confirmed'));

ALTER TABLE vehicle_specifications ADD CONSTRAINT ck_vspec_confirmed_carries_verified_at
  CHECK (verification_state <> 'confirmed' OR verified_at IS NOT NULL);

-- ---------- 7. the rules ----------
-- The claim's publisher is copied from its source, and a claim recorded as
-- agreeing must carry the value that is actually stored. Rule 6's four fields are
-- re-stated here so the refusal names the rule instead of a bare NOT NULL.
CREATE OR REPLACE FUNCTION prepare_spec_source_claim() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_source    data_sources;
  v_publisher publishers;
  s           vehicle_specifications;
BEGIN
  SELECT * INTO v_source FROM data_sources WHERE id = NEW.data_source_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'claim names source % which does not exist', NEW.data_source_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF v_source.publisher_id IS NULL THEN
    RAISE EXCEPTION 'source % has no publisher recorded, so its claim cannot count under decision 1; register the publisher and link the source to it first', NEW.data_source_id
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO v_publisher FROM publishers WHERE id = v_source.publisher_id;
  NEW.publisher_id        := v_publisher.id;
  NEW.publisher_key       := v_publisher.publisher_key;
  NEW.publisher_group_key := v_publisher.group_key;

  -- rule 6: a value keeps its source, reference URL, market and date
  IF btrim(coalesce(NEW.reference_url, '')) = '' THEN
    RAISE EXCEPTION 'claim on specification % has no reference URL; every value keeps the URL it was read from', NEW.specification_id
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.retrieved_at IS NULL THEN
    RAISE EXCEPTION 'claim on specification % has no date accessed; every value keeps the date it was read on', NEW.specification_id
      USING ERRCODE = 'check_violation';
  END IF;
  IF NEW.market_id IS NULL THEN
    RAISE EXCEPTION 'claim on specification % has no market; every value keeps the market it was published for', NEW.specification_id
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT * INTO s FROM vehicle_specifications WHERE id = NEW.specification_id;
  IF FOUND AND NEW.agreement = 'agrees' THEN
    IF s.value_number IS NOT NULL AND NEW.claimed_value_number IS DISTINCT FROM s.value_number THEN
      RAISE EXCEPTION 'claim on specification % is recorded as agreeing but carries % where the stored value is %',
        NEW.specification_id, NEW.claimed_value_number, s.value_number
        USING ERRCODE = 'check_violation';
    END IF;
    IF s.value_text IS NOT NULL AND NEW.claimed_value_text IS DISTINCT FROM s.value_text THEN
      RAISE EXCEPTION 'claim on specification % is recorded as agreeing but carries "%" where the stored value is "%"',
        NEW.specification_id, NEW.claimed_value_text, s.value_text
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END $$;

CREATE TRIGGER trg_prepare_spec_source_claim
  BEFORE INSERT OR UPDATE ON spec_source_claims
  FOR EACH ROW EXECUTE FUNCTION prepare_spec_source_claim();

-- Decision 1, at the only door a value can be confirmed through.
--
-- Two directions, on purpose:
--   * a caller that writes 'verified' without two independent agreeing claims is
--     refused (rule 4: the caller's word is not a second source);
--   * a caller that writes anything else gets the state derived from the claims,
--     and when the evidence does support confirmation the database confirms it
--     itself. That is rule 4 read forward: data is not confirmed until two
--     independent sources agree, and once they do, it is.
CREATE OR REPLACE FUNCTION assert_spec_verified_by_two_publishers() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_agree    integer;
  v_disagree integer;
  v_unclear  integer;
BEGIN
  SELECT count(DISTINCT c.publisher_group_key) FILTER (WHERE c.agreement = 'agrees'),
         count(*) FILTER (WHERE c.agreement = 'disagrees'),
         count(*) FILTER (WHERE c.agreement = 'unclear')
    INTO v_agree, v_disagree, v_unclear
    FROM spec_source_claims c
   WHERE c.specification_id = NEW.id;

  v_agree    := coalesce(v_agree, 0);
  v_disagree := coalesce(v_disagree, 0);
  v_unclear  := coalesce(v_unclear, 0);

  IF NEW.verification_status = 'verified'
     AND (v_agree < 2 OR v_disagree + v_unclear > 0) THEN
    RAISE EXCEPTION 'specification % cannot be confirmed: % independent publisher(s) agree and % claim(s) disagree or are unclear; decision 1 requires two independent publishers to agree and none to disagree',
      NEW.id, v_agree, v_disagree + v_unclear
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_disagree > 0 THEN
    NEW.verification_status := 'unverified';
    NEW.verification_state  := 'conflicting';
    NEW.verified_at         := NULL;
  ELSIF v_agree >= 2 THEN
    -- rule 4: two independent publishers agree, so the value is confirmed, and the
    -- database, not the caller, stamps when.
    NEW.verification_status := 'verified';
    NEW.verification_state  := 'confirmed';
    NEW.verified_at         := coalesce(NEW.verified_at, now());
  ELSIF v_agree = 1 THEN
    -- rule 5: one publisher is not a confirmation. The value is kept and shown,
    -- and it is never presented as confirmed.
    NEW.verification_status := 'unverified';
    NEW.verification_state  := 'incomplete';
    NEW.verified_at         := NULL;
  ELSE
    NEW.verification_status := 'unverified';
    NEW.verification_state  := 'unverified';
    NEW.verified_at         := NULL;
  END IF;

  RETURN NEW;
END $$;

CREATE TRIGGER trg_spec_verified_by_two_publishers
  BEFORE INSERT OR UPDATE ON vehicle_specifications
  FOR EACH ROW EXECUTE FUNCTION assert_spec_verified_by_two_publishers();

-- The other direction: a confirmed value cannot lose the evidence that confirms
-- it. Deleting or contradicting the second claim is refused rather than silently
-- downgrading a published value. Everything else re-derives the state from the
-- claims, so rule 5's 'incomplete' appears and disappears with the evidence.
CREATE OR REPLACE FUNCTION assert_verified_spec_keeps_evidence() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  v_spec     uuid;
  v_status   verification_status;
  v_agree    integer;
  v_disagree integer;
  v_unclear  integer;
BEGIN
  v_spec := coalesce(NEW.specification_id, OLD.specification_id);

  SELECT s.verification_status INTO v_status FROM vehicle_specifications s WHERE s.id = v_spec;
  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_status = 'verified' THEN
    SELECT count(DISTINCT c.publisher_group_key) FILTER (WHERE c.agreement = 'agrees'),
           count(*) FILTER (WHERE c.agreement = 'disagrees'),
           count(*) FILTER (WHERE c.agreement = 'unclear')
      INTO v_agree, v_disagree, v_unclear
      FROM spec_source_claims c
     WHERE c.specification_id = v_spec;

    IF coalesce(v_agree, 0) < 2 OR coalesce(v_disagree, 0) + coalesce(v_unclear, 0) > 0 THEN
      RAISE EXCEPTION 'specification % is confirmed and this change would leave it with % independent agreeing publisher(s) and % other claim(s); unconfirm it first',
        v_spec, coalesce(v_agree, 0), coalesce(v_disagree, 0) + coalesce(v_unclear, 0)
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  -- Re-derive the state through the rule above, which is the only place the state
  -- is computed.
  UPDATE vehicle_specifications
     SET updated_at = now()
   WHERE id = v_spec;

  RETURN NULL;
END $$;

CREATE TRIGGER trg_verified_spec_keeps_evidence
  AFTER INSERT OR UPDATE OR DELETE ON spec_source_claims
  FOR EACH ROW EXECUTE FUNCTION assert_verified_spec_keeps_evidence();

-- ---------- 8. the views ----------
-- The web computes these numbers today by reading dataset files at build time.
-- Phase 4 removes that read, so the counts have to exist in the database first.
-- The absence buckets follow 0006's value_state vocabulary (a specification row
-- always exists, and its state says whether a figure is known), not the draft's
-- separate absences table.
CREATE OR REPLACE VIEW v_configuration_completeness AS
WITH spec AS (
  SELECT vehicle_configuration_id,
         count(*) FILTER (WHERE publication_state = 'published'
                            AND value_state = 'value')                  AS filled,
         count(*) FILTER (WHERE publication_state = 'withheld')          AS withheld,
         count(*) FILTER (WHERE publication_state = 'published'
                            AND value_state = 'value'
                            AND verification_state = 'confirmed')        AS verified,
         count(*) FILTER (WHERE publication_state = 'published'
                            AND value_state = 'value'
                            AND verification_state = 'incomplete')       AS single_source,
         count(*) FILTER (WHERE publication_state = 'published'
                            AND value_state = 'unavailable')             AS absent_unavailable,
         count(*) FILTER (WHERE publication_state = 'published'
                            AND value_state = 'not_recorded')            AS absent_not_recorded,
         count(*) FILTER (WHERE publication_state = 'published'
                            AND value_state = 'not_applicable')          AS absent_not_applicable,
         count(*) FILTER (WHERE publication_state = 'published'
                            AND value_state = 'unknown')                 AS absent_unknown,
         count(*) FILTER (WHERE publication_state = 'published'
                            AND value_state = 'value')                   AS definitions_covered
    FROM vehicle_specifications
   GROUP BY vehicle_configuration_id
), total AS (
  SELECT count(*)::int AS total_definitions FROM specification_definitions WHERE scope = 'vehicle'
)
SELECT c.id                        AS vehicle_configuration_id,
       t.production_year_id,
       coalesce(s.filled, 0)::int        AS filled,
       coalesce(s.withheld, 0)::int      AS withheld,
       coalesce(s.verified, 0)::int      AS verified,
       coalesce(s.single_source, 0)::int AS single_source,
       coalesce(s.absent_unavailable, 0)::int    AS absent_unavailable,
       coalesce(s.absent_not_recorded, 0)::int   AS absent_not_recorded,
       coalesce(s.absent_not_applicable, 0)::int AS absent_not_applicable,
       coalesce(s.absent_unknown, 0)::int        AS absent_unknown,
       greatest(tot.total_definitions - coalesce(s.definitions_covered, 0), 0)::int AS unrecorded
  FROM vehicle_configurations c
  JOIN trims t ON t.id = c.trim_id
  CROSS JOIN total tot
  LEFT JOIN spec s ON s.vehicle_configuration_id = c.id;

COMMENT ON VIEW v_configuration_completeness IS
  'Per configuration: values published, values withheld, values confirmed, values with one source, absences by
value_state, and definitions with no value at all (unrecorded). unrecorded is the number that stops an empty page
looking complete.';

CREATE OR REPLACE VIEW v_model_completeness AS
WITH per_config AS (
   SELECT g.model_id, v.*
     FROM v_configuration_completeness v
     JOIN vehicle_configurations c ON c.id = v.vehicle_configuration_id
     JOIN trims tr ON tr.id = c.trim_id
     JOIN production_years py ON py.id = tr.production_year_id
     JOIN generations g ON g.id = py.generation_id
)
SELECT m.id AS model_id,
        count(p.vehicle_configuration_id)::int AS configurations,
        coalesce(sum(p.filled), 0)::int         AS filled,
        coalesce(sum(p.withheld), 0)::int       AS withheld,
        coalesce(sum(p.unrecorded), 0)::int     AS unrecorded,
        CASE
          WHEN count(p.vehicle_configuration_id) = 0 THEN 'blocked'
          WHEN bool_and(p.filled > 0 AND p.unrecorded = 0 AND p.absent_unknown = 0) THEN 'complete'
          WHEN coalesce(sum(p.filled), 0) > 0 THEN 'partial'
          ELSE 'blocked'
        END AS state
   FROM vehicle_models m
   LEFT JOIN per_config p ON p.model_id = m.id
  GROUP BY m.id;

COMMENT ON VIEW v_model_completeness IS
  'Per model: complete when every configuration has values and nothing unrecorded or unknown, partial when some
values exist, blocked when none do. A production year with no generation is not counted against any model, which is
why the column exists and is checked in Phase 4.';

CREATE OR REPLACE VIEW v_model_verification AS
WITH per_model AS (
  SELECT g.model_id,
         count(*) FILTER (WHERE s.publication_state = 'published'
                            AND s.verification_state = 'confirmed')   AS confirmed,
         count(*) FILTER (WHERE s.publication_state = 'published'
                            AND s.verification_state = 'incomplete')  AS incomplete,
         count(*) FILTER (WHERE s.publication_state = 'published'
                            AND s.verification_state = 'conflicting') AS conflicting,
         count(*) FILTER (WHERE s.publication_state = 'published'
                            AND s.verification_state = 'unverified')  AS unverified
    FROM vehicle_specifications s
    JOIN vehicle_configurations c ON c.id = s.vehicle_configuration_id
    JOIN trims tr ON tr.id = c.trim_id
    JOIN production_years py ON py.id = tr.production_year_id
    JOIN generations g ON g.id = py.generation_id
   GROUP BY g.model_id
)
SELECT m.id AS model_id,
       coalesce(pm.confirmed, 0)::int   AS confirmed,
       coalesce(pm.incomplete, 0)::int  AS incomplete,
       coalesce(pm.conflicting, 0)::int AS conflicting,
       coalesce(pm.unverified, 0)::int  AS unverified
  FROM vehicle_models m
  LEFT JOIN per_model pm ON pm.model_id = m.id;

COMMENT ON VIEW v_model_verification IS
  'Per model: how many published values are confirmed by two independent publishers, how many have exactly one
(rule 5''s incomplete state), how many have a contradicting source, and how many have none. This is the only counter
that answers decision 1, and it is reported beside the model count, never instead of it.';

-- Rule 6, read back: every value with each of its claims, showing the source, the
-- reference URL, the market, the date accessed and the verification state in one
-- row. A value with no claim appears once with the claim columns NULL, which is
-- what makes the gap visible instead of silent.
CREATE OR REPLACE VIEW v_spec_verification_record AS
SELECT s.id                        AS specification_id,
       d.code                      AS field_code,
       s.vehicle_configuration_id,
       s.value_state,
       s.publication_state,
       s.verification_state,
       s.verification_status,
       s.verified_at,
       c.id                        AS claim_id,
       c.data_source_id,
       ds.name                     AS source_name,
       c.reference_url,
       m.code                      AS market_code,
       c.retrieved_at              AS date_accessed,
       c.publisher_key,
       c.publisher_group_key,
       p.kind                      AS publisher_kind,
       c.agreement,
       c.quoted_line
  FROM vehicle_specifications s
  LEFT JOIN specification_definitions d ON d.id = s.definition_id
  LEFT JOIN spec_source_claims c ON c.specification_id = s.id
  LEFT JOIN data_sources ds ON ds.id = c.data_source_id
  LEFT JOIN publishers p ON p.id = c.publisher_id
  LEFT JOIN markets m ON m.id = c.market_id;

COMMENT ON VIEW v_spec_verification_record IS
  'Decision 1, rule 6: one row per value per claim, carrying the source, the reference URL, the market, the date
accessed and the verification state. This is the record the rule asks for, and the query a reviewer reads.';

-- The other half of rule 6: values that have no record yet. Empty is the honest
-- state; a row here is a value that exists with no source behind it.
CREATE OR REPLACE VIEW v_spec_values_without_record AS
SELECT s.id AS specification_id,
       s.vehicle_configuration_id,
       d.code AS field_code,
       s.verification_state,
       s.publication_state
  FROM vehicle_specifications s
  LEFT JOIN specification_definitions d ON d.id = s.definition_id
 WHERE s.value_state = 'value'
   AND NOT EXISTS (SELECT 1 FROM spec_source_claims c WHERE c.specification_id = s.id);

COMMENT ON VIEW v_spec_values_without_record IS
  'Rule 6: every value with no claim behind it. A value here is stored but not recorded, so it can never be
confirmed; the importer must leave this view empty.';

-- Down Migration
-- Reverses 0021 exactly, in reverse order. The one thing it restores from data
-- is step 6: every value row and every configuration this migration downgraded goes
-- back to the status it had. The rules are dropped before that restore, because the rule that
-- refuses a verified row with no evidence behind it would refuse the restore
-- itself.

DROP VIEW IF EXISTS v_spec_values_without_record;
DROP VIEW IF EXISTS v_spec_verification_record;
DROP VIEW IF EXISTS v_model_verification;
DROP VIEW IF EXISTS v_model_completeness;
DROP VIEW IF EXISTS v_configuration_completeness;

DROP TRIGGER IF EXISTS trg_verified_spec_keeps_evidence ON spec_source_claims;
DROP TRIGGER IF EXISTS trg_spec_verified_by_two_publishers ON vehicle_specifications;
DROP TRIGGER IF EXISTS trg_prepare_spec_source_claim ON spec_source_claims;
DROP FUNCTION IF EXISTS assert_verified_spec_keeps_evidence();
DROP FUNCTION IF EXISTS assert_spec_verified_by_two_publishers();
DROP FUNCTION IF EXISTS prepare_spec_source_claim();

-- The two states this migration tied together go first, so the restore below can
-- put a row back to 'verified' without carrying a state the old row never had.
ALTER TABLE vehicle_specifications DROP CONSTRAINT IF EXISTS ck_vspec_confirmed_carries_verified_at;
ALTER TABLE vehicle_specifications DROP CONSTRAINT IF EXISTS ck_vspec_confirmed_means_verified;
ALTER TABLE vehicle_specifications DROP CONSTRAINT IF EXISTS ck_vspec_published_carries_no_withhold;
ALTER TABLE vehicle_specifications DROP CONSTRAINT IF EXISTS ck_vspec_withheld_needs_a_reason;

-- Restore the statuses this migration changed, from its own record.
UPDATE vehicle_specifications s
   SET verification_status = d.previous_status
  FROM spec_verification_downgrades d
 WHERE d.specification_id = s.id;

DROP TABLE IF EXISTS spec_verification_downgrades;

-- The configurations this migration changed, from their own record.
UPDATE vehicle_configurations c
   SET verification_status = d.previous_status
  FROM configuration_verification_downgrades d
 WHERE d.configuration_id = c.id;

DROP TABLE IF EXISTS configuration_verification_downgrades;

DROP INDEX IF EXISTS ix_vspec_verification_state;
DROP INDEX IF EXISTS ix_vspec_published;
ALTER TABLE vehicle_specifications DROP COLUMN IF EXISTS verification_state;
ALTER TABLE vehicle_specifications DROP COLUMN IF EXISTS verified_at;
ALTER TABLE vehicle_specifications DROP COLUMN IF EXISTS withheld_at;
ALTER TABLE vehicle_specifications DROP COLUMN IF EXISTS withheld_review_flag;
ALTER TABLE vehicle_specifications DROP COLUMN IF EXISTS withheld_reason;
ALTER TABLE vehicle_specifications DROP COLUMN IF EXISTS publication_state;

DROP TABLE IF EXISTS spec_source_claims;

DROP INDEX IF EXISTS ix_data_sources_publisher_id;
ALTER TABLE data_sources DROP COLUMN IF EXISTS publisher_id;

DROP TRIGGER IF EXISTS trg_prepare_publisher ON publishers;
DROP FUNCTION IF EXISTS prepare_publisher();
DROP TABLE IF EXISTS publishers;

DROP TYPE IF EXISTS spec_verification_state;
DROP TYPE IF EXISTS publisher_kind;
DROP TYPE IF EXISTS claim_agreement;
DROP TYPE IF EXISTS publication_state;
DROP TYPE IF EXISTS absence_reason;
