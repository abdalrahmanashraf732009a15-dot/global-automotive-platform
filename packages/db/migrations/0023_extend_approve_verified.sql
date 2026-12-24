-- Up Migration
-- ---------------------------------------------------------------------------
-- 0023 - verification for the WP21 tables (order 046, items 1-3).
--
-- 0022 gave `product_categories`, `products` and `service_centers` a
-- verification level and let a seeder write `verified` straight into the row.
-- That is the fake verified 0010 and 0012 exist to stop: a level nobody recorded
-- an act for. This migration closes it the same way the rest of the catalogue is
-- closed:
--
--   1. `fn_approve_verified` learns the three tables. Promotion goes through it,
--      with a reviewer, a confidence of 90-100 and a reason.
--   2. `vdv_require_approval` is attached to the three tables, so a plain
--      INSERT or UPDATE that writes `verified` is refused.
--   3. `verification_status_audit` is attached to the three tables, so every
--      level change leaves a row in `verification_audit`.
--   4. `source_id` becomes NOT NULL on `product_categories` and `products`, and
--      the two provenance checks stop being NOT VALID and start saying something
--      a row can fail: a row above `unverified` names the page it was read from
--      and the day it was read.
--
-- The five fixtures that wrote taxonomy and product rows without provenance now
-- write a `data_sources` row and point at it (packages/db/tests/constraint_tests.sql
-- and apps/api/test/search.spec.ts), which is what makes NOT NULL possible
-- without taking the Database and API suites red.
--
-- `verified_by` is added to all three tables because fn_approve_verified records
-- the reviewer in that column; `service_centers` also keeps `verified_note`,
-- which 0022 requires for a verified row.
-- ---------------------------------------------------------------------------

ALTER TABLE service_centers ADD COLUMN verified_by uuid REFERENCES users(id) DEFERRABLE;
ALTER TABLE product_categories
  ADD COLUMN verified_by uuid REFERENCES users(id) DEFERRABLE,
  ADD COLUMN verified_at timestamptz;
ALTER TABLE products
  ADD COLUMN verified_by uuid REFERENCES users(id) DEFERRABLE,
  ADD COLUMN verified_at timestamptz;

-- The checks 0022 could only write NOT VALID, because the fixtures below had no
-- source. They do now, so the rule is VALID and stronger: a claim above
-- `unverified` names its page and the day it was read.
ALTER TABLE product_categories DROP CONSTRAINT IF EXISTS ck_product_categories_provenance;
ALTER TABLE products DROP CONSTRAINT IF EXISTS ck_products_provenance;

ALTER TABLE product_categories ALTER COLUMN source_id SET NOT NULL;
ALTER TABLE products ALTER COLUMN source_id SET NOT NULL;

ALTER TABLE product_categories ADD CONSTRAINT ck_product_categories_provenance
  CHECK (
    verification_status = 'unverified'
    OR (source_url IS NOT NULL AND source_fetched_at IS NOT NULL)
  );
ALTER TABLE products ADD CONSTRAINT ck_products_provenance
  CHECK (
    verification_status = 'unverified'
    OR (source_url IS NOT NULL AND source_fetched_at IS NOT NULL)
  );

-- ---------- fn_approve_verified: the three WP21 tables join the list ----------
CREATE OR REPLACE FUNCTION public.fn_approve_verified(
  p_table text,
  p_record_id uuid,
  p_confidence integer,
  p_actor uuid,
  p_reason text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_count integer;
BEGIN
  IF p_confidence IS NULL OR p_confidence NOT BETWEEN 90 AND 100 THEN
    RAISE EXCEPTION 'Cannot mark as verified: confidence must be an integer from 90 to 100 (got %)', p_confidence
      USING ERRCODE = 'check_violation';
  END IF;
  IF p_table IS NULL OR p_table NOT IN (
    'asset_licenses', 'engine_configurations', 'vehicle_configurations', 'dimensions',
    'vehicle_specifications', 'vehicle_slot_options', 'compatibility_records',
    'product_categories', 'products', 'service_centers'
  ) THEN
    RAISE EXCEPTION 'Table not allowed for verification: %', p_table
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF p_actor IS NULL THEN
    RAISE EXCEPTION 'A reviewer is required to mark a row verified'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  INSERT INTO vdv_internal.approval_context (backend_pid, table_name, record_id, actor_id, confidence)
  VALUES (pg_backend_pid(), p_table, p_record_id, p_actor, p_confidence);
  PERFORM set_config('app.actor', p_actor::text, true);
  PERFORM set_config('app.reason', coalesce(p_reason, ''), true);
  PERFORM set_config('app.confidence', p_confidence::text, true);

  EXECUTE format(
    'UPDATE public.%I SET verification_status = ''verified'', verified_by = $1, verified_at = now() '
    'WHERE id = $2 AND verification_status <> ''verified''', p_table
  ) USING p_actor, p_record_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Record not found or already verified: % / %', p_table, p_record_id
      USING ERRCODE = 'no_data_found';
  END IF;
  IF EXISTS (SELECT 1 FROM vdv_internal.approval_context WHERE backend_pid = pg_backend_pid()) THEN
    RAISE EXCEPTION 'Verification guard failed to consume the approval'
      USING ERRCODE = 'check_violation';
  END IF;

  PERFORM set_config('app.confidence', '', true);
  PERFORM set_config('app.reason', '', true);
  PERFORM set_config('app.actor', '', true);
END $$;
REVOKE ALL ON FUNCTION public.fn_approve_verified(text, uuid, integer, uuid, text) FROM PUBLIC;

-- ---------- the two guards on the three tables ----------
DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['product_categories', 'products', 'service_centers'] LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_vdv_require_approval BEFORE INSERT OR UPDATE ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION public.vdv_require_approval()', v_table
    );
    EXECUTE format(
      'CREATE TRIGGER trg_%s_verification_status_audit '
      'AFTER INSERT OR UPDATE OF verification_status ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION public.verification_status_audit()', v_table, v_table
    );
  END LOOP;
END $$;

-- Down Migration
DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['product_categories', 'products', 'service_centers'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_vdv_require_approval ON public.%I', v_table);
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_verification_status_audit ON public.%I', v_table, v_table);
  END LOOP;
END $$;

-- Back to the seven tables 0012 allowed.
CREATE OR REPLACE FUNCTION public.fn_approve_verified(
  p_table text,
  p_record_id uuid,
  p_confidence integer,
  p_actor uuid,
  p_reason text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_count integer;
BEGIN
  IF p_confidence IS NULL OR p_confidence NOT BETWEEN 90 AND 100 THEN
    RAISE EXCEPTION 'Cannot mark as verified: confidence must be an integer from 90 to 100 (got %)', p_confidence
      USING ERRCODE = 'check_violation';
  END IF;
  IF p_table IS NULL OR p_table NOT IN (
    'asset_licenses', 'engine_configurations', 'vehicle_configurations', 'dimensions',
    'vehicle_specifications', 'vehicle_slot_options', 'compatibility_records'
  ) THEN
    RAISE EXCEPTION 'Table not allowed for verification: %', p_table
      USING ERRCODE = 'invalid_parameter_value';
  END IF;
  IF p_actor IS NULL THEN
    RAISE EXCEPTION 'A reviewer is required to mark a row verified'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  INSERT INTO vdv_internal.approval_context (backend_pid, table_name, record_id, actor_id, confidence)
  VALUES (pg_backend_pid(), p_table, p_record_id, p_actor, p_confidence);
  PERFORM set_config('app.actor', p_actor::text, true);
  PERFORM set_config('app.reason', coalesce(p_reason, ''), true);
  PERFORM set_config('app.confidence', p_confidence::text, true);

  EXECUTE format(
    'UPDATE public.%I SET verification_status = ''verified'', verified_by = $1, verified_at = now() '
    'WHERE id = $2 AND verification_status <> ''verified''', p_table
  ) USING p_actor, p_record_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Record not found or already verified: % / %', p_table, p_record_id
      USING ERRCODE = 'no_data_found';
  END IF;
  IF EXISTS (SELECT 1 FROM vdv_internal.approval_context WHERE backend_pid = pg_backend_pid()) THEN
    RAISE EXCEPTION 'Verification guard failed to consume the approval'
      USING ERRCODE = 'check_violation';
  END IF;

  PERFORM set_config('app.confidence', '', true);
  PERFORM set_config('app.reason', '', true);
  PERFORM set_config('app.actor', '', true);
END $$;
REVOKE ALL ON FUNCTION public.fn_approve_verified(text, uuid, integer, uuid, text) FROM PUBLIC;

ALTER TABLE product_categories DROP CONSTRAINT IF EXISTS ck_product_categories_provenance;
ALTER TABLE products DROP CONSTRAINT IF EXISTS ck_products_provenance;
ALTER TABLE product_categories ALTER COLUMN source_id DROP NOT NULL;
ALTER TABLE products ALTER COLUMN source_id DROP NOT NULL;
ALTER TABLE product_categories ADD CONSTRAINT ck_product_categories_provenance
  CHECK (verification_status = 'unverified' OR source_id IS NOT NULL) NOT VALID;
ALTER TABLE products ADD CONSTRAINT ck_products_provenance
  CHECK (verification_status = 'unverified' OR source_id IS NOT NULL) NOT VALID;
ALTER TABLE products
  DROP COLUMN IF EXISTS verified_at,
  DROP COLUMN IF EXISTS verified_by;
ALTER TABLE product_categories
  DROP COLUMN IF EXISTS verified_at,
  DROP COLUMN IF EXISTS verified_by;
ALTER TABLE service_centers DROP COLUMN IF EXISTS verified_by;
