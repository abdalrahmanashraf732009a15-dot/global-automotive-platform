-- Up Migration
-- 0043 — a verified row that changes its facts stops being verified (WP43 follow-up)
--
-- The hole this closes.
--
-- `0012`'s `vdv_require_approval` refuses a row that *becomes* verified without an approval, and
-- it deliberately lets an ordinary edit through:
--
--     IF TG_OP = 'UPDATE' THEN
--       IF OLD.verification_status = 'verified'
--          AND OLD.id IS NOT DISTINCT FROM NEW.id
--          AND OLD.verified_by IS NOT DISTINCT FROM NEW.verified_by
--          AND OLD.verified_at IS NOT DISTINCT FROM NEW.verified_at THEN
--         RETURN NEW;   -- "ordinary edits to existing verified rows do not reapprove them"
--       END IF;
--
-- The comment behind that line is right about one thing and wrong about another. An edit does not
-- need a new approval, but it does need the approval to stop being true: on a catalogue row the
-- reviewer signed for a name, a maker and a source, and:
--
--     UPDATE vehicle_models SET name = 'Corolla 2027' WHERE id = <a verified row>;
--
-- left the row `verified`, with `verified_by` still naming the reviewer who never saw that name.
-- The audit trigger said nothing, because `verification_status` did not change. A visitor reads
-- «موثّق» over a fact no person checked, which is the one thing the word is not allowed to mean.
--
-- What this migration adds, and nothing else:
--
--   1. `vdv_demote_edited_verified()`, an AFTER UPDATE trigger function, attached to the eleven
--      tables `vdv_require_approval` guards. When a row that is `verified` before and after the
--      statement has changed any column other than the four that carry no fact — `updated_at`,
--      `verification_status`, `verified_by`, `verified_at` — the row goes back to `unverified`
--      with its attribution cleared.
--   2. The demotion is a normal status transition, written by the existing audit trigger
--      (`verification_status_audit`, 0010): `verified → unverified`, with the actor the writer
--      named and a reason that lists the columns that changed. Nothing here writes
--      `verification_audit` itself, so there is still exactly one writer of that table.
--
-- Why every column rather than a per-table list of "important" ones:
--
-- A list is a promise to keep it current. The day someone adds `trim_name` or `engine_code` to a
-- guarded table, a list silently stops covering the row it was written for, and the hole comes
-- back without a failing test. The bookkeeping four are the columns that describe the approval
-- rather than the fact, and they are the same four on every guarded table, so the rule is one
-- rule. The cost is that a harmless edit (a typo in `notes`) also sends the row back for review.
-- That is the direction to be wrong in: a re-review costs a minute, and a stale «موثّق» costs the
-- reader's trust in every other badge on the page.
--
-- What is deliberately not here:
--
--   - No row is rewritten by the migration. Every verified row keeps its level until somebody
--     edits it.
--   - No new status. The demoted row goes to `unverified`, not to `in_review`: nobody has it in
--     hand yet, and `in_review` would claim that somebody does.
--   - No change to `vdv_require_approval`. The guard still refuses an unattributed `verified`;
--     this is the second half of the same rule, not a replacement for it.
--   - `fn_approve_verified` is untouched. Re-approving a demoted row is the same call it always
--     was, because the row is no longer `verified` and the function's `WHERE` accepts it again.
--
-- Rollback (`-- Down Migration`) drops the eleven triggers and the function. No row is rewritten
-- in either direction, and every audit row the demotion wrote stays: a rollback stops future
-- demotions, it does not rewrite history.
-- ---------------------------------------------------------------------------

-- ---------- 1. the trigger function ----------
CREATE OR REPLACE FUNCTION public.vdv_demote_edited_verified() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_before   jsonb;
  v_after    jsonb;
  v_columns  text;
  v_reason   text;
  v_previous text;
BEGIN
  IF OLD.verification_status <> 'verified' OR NEW.verification_status <> 'verified' THEN
    RETURN NULL;
  END IF;

  v_before := to_jsonb(OLD) - ARRAY['updated_at', 'verification_status', 'verified_by', 'verified_at'];
  v_after := to_jsonb(NEW) - ARRAY['updated_at', 'verification_status', 'verified_by', 'verified_at'];

  IF v_after IS NOT DISTINCT FROM v_before THEN
    RETURN NULL;
  END IF;

  SELECT string_agg(key, ', ' ORDER BY key) INTO v_columns
    FROM jsonb_each(v_after) a
   WHERE a.value IS DISTINCT FROM (v_before -> a.key);

  v_reason := format(
    'auto-demoted: a verified row changed (%s); it needs a review again',
    coalesce(v_columns, 'no column this rule compares')
  );

  /* The audit row takes its reason from `app.reason`, which the writer's own statement may have
     set for another purpose. Put this reason in for the duration of the demotion and put the
     previous value back afterwards, so one row's reason is never attributed to the next. */
  v_previous := current_setting('app.reason', true);
  PERFORM set_config('app.reason', v_reason, true);

  EXECUTE format(
    'UPDATE public.%I
        SET verification_status = ''unverified'', verified_by = NULL, verified_at = NULL
      WHERE id = $1 AND verification_status = ''verified''',
    TG_TABLE_NAME
  ) USING NEW.id;

  PERFORM set_config('app.reason', coalesce(v_previous, ''), true);
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.vdv_demote_edited_verified() FROM PUBLIC;

COMMENT ON FUNCTION public.vdv_demote_edited_verified() IS
  'WP43 (0043): a verified row whose content changes goes back to unverified, with its '
  'attribution cleared and the change recorded in verification_audit.';

-- ---------- 2. the eleven tables ----------
DO $$
DECLARE
  v_table text;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'asset_licenses', 'engine_configurations', 'vehicle_configurations', 'dimensions',
    'vehicle_specifications', 'vehicle_slot_options', 'compatibility_records',
    'product_categories', 'products', 'service_centers', 'vehicle_models'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER trg_vdv_demote_edited_verified AFTER UPDATE ON public.%I '
      'FOR EACH ROW EXECUTE FUNCTION public.vdv_demote_edited_verified()', v_table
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
    'vehicle_specifications', 'vehicle_slot_options', 'compatibility_records',
    'product_categories', 'products', 'service_centers', 'vehicle_models'
  ] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_vdv_demote_edited_verified ON public.%I', v_table);
  END LOOP;
END $$;

DROP FUNCTION IF EXISTS public.vdv_demote_edited_verified();
