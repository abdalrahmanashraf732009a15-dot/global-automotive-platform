-- Up Migration
-- fn_approve_verified is the only door to `verified`, but 0023 let it
-- resurrect rejected/deprecated rows (only `<> 'verified'` was refused)
-- and accepted an empty reason. The API already approves pending rows
-- only; the database door now states the same rule for every caller.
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
  IF p_reason IS NULL OR btrim(p_reason) = '' THEN
    RAISE EXCEPTION 'A reason is required to mark a row verified'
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
    'WHERE id = $2 AND verification_status IN (''unverified'', ''in_review'')', p_table
  ) USING p_actor, p_record_id;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count <> 1 THEN
    RAISE EXCEPTION 'Record not found or not pending verification: % / %', p_table, p_record_id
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

-- Down Migration
-- Restores the 0023 function body verbatim.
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
