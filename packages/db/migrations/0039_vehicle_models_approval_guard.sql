-- Up Migration
-- 0039 — the catalogue's models join the approval path (WP43, order 066)
--
-- The hole this closes.
--
-- `0031` (WP58) gave `vehicle_models` the same provenance columns the seven fact
-- tables carry: `source_id`, `verification_status`, `verified_by`, `verified_at`,
-- and the check that a verified row names a reviewer and a date. It did not give
-- the table the guard. `vdv_require_approval` (0012) is attached to seven tables
-- and to the three WP21 tables (0023), and `fn_approve_verified` refuses any table
-- outside its list — so on `vehicle_models` this statement succeeded from any SQL
-- client:
--
--     UPDATE vehicle_models
--        SET verification_status = 'verified', verified_by = <anyone>, verified_at = now()
--      WHERE id = <any row>;
--
-- That is the one thing the word "verified" is not allowed to mean. A model could
-- claim it with no reviewer, no confidence and no reason, and the audit trail would
-- record the change as if a person had made it.
--
-- What this migration adds, and nothing else:
--
--   1. `vehicle_models` joins `fn_approve_verified`'s allowed list, so the function
--      — the only writer that sets `verified` together with a reviewer, a confidence
--      of 90-100 and a reason — can reach the table.
--   2. `vdv_require_approval` is attached to `vehicle_models`, so a plain INSERT or
--      UPDATE that writes `verified` is refused with SQLSTATE 42501 unless the
--      approval context for this backend, this table and this row exists.
--
-- The audit trail needs no work here: `0031` already attaches
-- `verification_status_audit`, so every level change lands in `verification_audit`
-- with the reviewer, the reason and the confidence that were in force at the time.
--
-- What is deliberately not here:
--
--   - No row is rewritten. Every model keeps the level it holds, which after the
--     WP58 import is `unverified` for all 301 of them. Promoting a row is a person's act in
--     the WP43 admin console (through `fn_approve_verified`), not a migration;
--     `scripts/admin/verify-review.ts` measures the result from the outside.
--   - `generations` is not included. It carries no `verification_status` and no
--     `source_id` (0001), so there is no level on it to guard; a generation's
--     provenance is its model's. Adding a level there is a schema decision, not this
--     work package.
--   - The child tables under a model (`vehicle_configurations`,
--     `vehicle_specifications`, `dimensions`, `engine_configurations`) are already
--     guarded by 0012 and already in the allowed list. The review pass reaches them
--     through the same function; this migration does not touch them.
--
-- Measured on PostgreSQL 19 with 0001-0031, the seed and the Egyptian catalogue
-- import applied, before writing this:
--
--   vehicle_models rows: 301, all `unverified`, 0 verified
--   verification_audit rows for `vehicle_models`: 0
--   a direct UPDATE to `verified` on one row: succeeded  (the hole)
--
-- and after it:
--
--   the same UPDATE: 42501, "Use fn_approve_verified to mark a row verified or
--   change its verification attribution"
--   `fn_approve_verified('vehicle_models', ...)`: succeeds, writes verified_by,
--   verified_at and one `verification_audit` row carrying reviewer, reason and
--   confidence.
--
-- Both are re-measured on every run by `scripts/admin/verify-review.ts`, which CI
-- runs against this migration rather than trusting the numbers above.
--
-- Rollback (`-- Down Migration`) drops the trigger and restores the function
-- without `vehicle_models`. No row is rewritten in either direction, so a rollback
-- leaves every row at the level it held and keeps every audit row that was written.
-- A model already promoted stays promoted — the guard stops new unattributed
-- claims, it does not retract old ones — and the check that a verified row names
-- its reviewer (`ck_vehicle_models_verified_fields`, 0031) still holds.
-- ---------------------------------------------------------------------------

-- ---------- 1. fn_approve_verified learns `vehicle_models` ----------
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
    'product_categories', 'products', 'service_centers', 'vehicle_models'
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

-- ---------- 2. the guard on `vehicle_models` ----------
-- The audit trigger is 0031's (`trg_vehicle_models_verification_status_audit`); the
-- guard is this one. A database that ran 0031 already has the trail, so only the
-- half that refuses an unattributed claim is added here.
CREATE TRIGGER trg_vdv_require_approval
  BEFORE INSERT OR UPDATE ON public.vehicle_models
  FOR EACH ROW EXECUTE FUNCTION public.vdv_require_approval();

COMMENT ON TRIGGER trg_vdv_require_approval ON public.vehicle_models IS
  'WP43 (0039): a model row may only become verified through fn_approve_verified, which '
  'records a reviewer, a confidence of 90-100 and a reason.';

-- Down Migration
DROP TRIGGER IF EXISTS trg_vdv_require_approval ON public.vehicle_models;

-- Back to the list 0023 allowed: the ten tables, without `vehicle_models`.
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
