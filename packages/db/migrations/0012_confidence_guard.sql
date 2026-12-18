-- Up Migration
-- Keep the one-use approval context away from catalogue writers. A custom GUC
-- alone is not authority: any SQL client can set app.actor and app.confidence.
CREATE SCHEMA vdv_internal;
REVOKE ALL ON SCHEMA vdv_internal FROM PUBLIC;
CREATE TABLE vdv_internal.approval_context (
  backend_pid integer PRIMARY KEY,
  table_name text NOT NULL,
  record_id uuid NOT NULL,
  actor_id uuid NOT NULL,
  confidence integer NOT NULL CHECK (confidence BETWEEN 90 AND 100)
);
REVOKE ALL ON vdv_internal.approval_context FROM PUBLIC;

CREATE FUNCTION public.vdv_require_approval() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF NEW.verification_status <> 'verified' THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.verification_status = 'verified'
       AND OLD.id IS NOT DISTINCT FROM NEW.id
       AND OLD.verified_by IS NOT DISTINCT FROM NEW.verified_by
       AND OLD.verified_at IS NOT DISTINCT FROM NEW.verified_at THEN
      -- Ordinary edits to existing verified rows do not reapprove them. In particular,
      -- migration 0012 does not backfill the 18 legacy rows deferred to M2.
      RETURN NEW;
    END IF;

    DELETE FROM vdv_internal.approval_context
    WHERE backend_pid = pg_backend_pid()
      AND table_name = TG_TABLE_NAME
      AND record_id = NEW.id
      AND actor_id = NEW.verified_by
      AND confidence::text = current_setting('app.confidence', true);
    IF FOUND AND TG_TABLE_SCHEMA = 'public' THEN
      RETURN NEW;
    END IF;
  END IF;

  RAISE EXCEPTION 'Use fn_approve_verified to mark a row verified or change its verification attribution'
    USING ERRCODE = 'insufficient_privilege';
END $$;
REVOKE ALL ON FUNCTION public.vdv_require_approval() FROM PUBLIC;

CREATE FUNCTION public.fn_approve_verified(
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
-- The deployed app and migrations currently share the owner role. A future
-- separate API role must be granted only EXECUTE here, not internal access.
REVOKE ALL ON FUNCTION public.fn_approve_verified(text, uuid, integer, uuid, text) FROM PUBLIC;

DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'asset_licenses', 'engine_configurations', 'vehicle_configurations', 'dimensions',
    'vehicle_specifications', 'vehicle_slot_options', 'compatibility_records'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_vdv_require_approval BEFORE INSERT OR UPDATE ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION public.vdv_require_approval()', v_table
    );
  END LOOP;
END $$;

-- Down Migration
DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'asset_licenses', 'engine_configurations', 'vehicle_configurations', 'dimensions',
    'vehicle_specifications', 'vehicle_slot_options', 'compatibility_records'
  ] LOOP
    EXECUTE format('DROP TRIGGER trg_vdv_require_approval ON public.%I', v_table);
  END LOOP;
END $$;
DROP FUNCTION public.fn_approve_verified(text, uuid, integer, uuid, text);
DROP FUNCTION public.vdv_require_approval();
DROP TABLE vdv_internal.approval_context;
DROP SCHEMA vdv_internal;
