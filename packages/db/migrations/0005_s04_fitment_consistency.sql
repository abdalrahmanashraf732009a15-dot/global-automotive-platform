-- Up Migration
-- ---------------------------------------------------------------------------
-- Standard 4, the other direction: a fitment that is offered must not lose the
-- record that justified it.
--
-- assert_slot_option_fitment() checks the record when a slot option is created or
-- re-verified. Nothing checked the record afterwards, so revoking or deleting it
-- left an offered fitment standing on a record that no longer says what it said.
-- This trigger refuses that, and names how many slot options depend on the record.
-- Verifying a record is always allowed: it can only add coverage.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION assert_compat_record_stays_offered() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  dependent integer;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.verification_status IS NOT DISTINCT FROM OLD.verification_status THEN
    RETURN NEW; -- not a status change; nothing to police
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.verification_status = 'verified' THEN
    RETURN NEW; -- verifying only ever adds coverage
  END IF;

  SELECT count(*) INTO dependent
  FROM vehicle_slot_options vso
  JOIN customization_options o ON o.id = vso.option_id
  WHERE o.product_id = OLD.product_id;

  IF dependent > 0 THEN
    RAISE EXCEPTION 'standard 4: compatibility record % for product % cannot be revoked or deleted while % slot option(s) offer that product; unoffer it first',
      OLD.id, OLD.product_id, dependent
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_compat_record_stays_offered ON compatibility_records;
CREATE TRIGGER trg_compat_record_stays_offered
  BEFORE UPDATE OF verification_status OR DELETE ON compatibility_records
  FOR EACH ROW EXECUTE FUNCTION assert_compat_record_stays_offered();

-- Down Migration
DROP TRIGGER IF EXISTS trg_compat_record_stays_offered ON compatibility_records;
DROP FUNCTION IF EXISTS assert_compat_record_stays_offered();
