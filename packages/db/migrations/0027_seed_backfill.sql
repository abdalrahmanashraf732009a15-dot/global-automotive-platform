-- Up Migration
-- ---------------------------------------------------------------------------
-- 0027 - the legacy seed rows go back to `unverified` (order 056, WP42).
--
-- What the debt is
--
--   The M1 seed wrote the seeded vehicles' 18 fact rows as `verified` with no
--   `verified_by` and no `verified_at`. The seed was fixed when 0010 shipped - it
--   writes `unverified` now, because citing a source is not making a check - but
--   0010 deliberately left the rows it found at `verified` and took its four
--   checks as NOT VALID rather than rewriting data inside a schema migration
--   (0010 §F; docs/architecture/verification-flow.md §"What this does not do
--   yet", item 5). Those rows are the M1 debt, listed as "18 legacy seed rows
--   backfill" under Deferred to M2 in docs/reports/m1-final-report.md.
--
--   The four tables are the four 0010 named: engine_configurations,
--   vehicle_configurations, dimensions, vehicle_specifications.
--
-- What this migration does
--
--   * It reverts a row only when the row carries the debt: `verification_status
--     = 'verified'` AND `verified_by IS NULL` AND `verified_at IS NULL`, in those
--     four tables. That predicate is the debt itself. It is not widened to "every
--     verified row", not to a table 0010 did not name, and not to the seven
--     tables `fn_approve_verified` covers.
--
--   * It captures the exact ids it is about to change in a temporary table
--     before it changes anything. The audit trail can then be checked against
--     the rows actually reverted instead of against a predicate on the
--     post-state: "unverified with no attribution" describes every unverified
--     row in the table, which is most of the table, and a trail written from that
--     predicate would be a false record for thousands of rows that were never
--     verified at all.
--
--   * It writes no audit row of its own. `verification_status_audit` (0010) is a
--     trigger on UPDATE OF verification_status on all four tables and is the only
--     writer of that trail; an INSERT here would produce two rows for every
--     reverted row, one attributed and one not. Instead this migration sets
--     `app.actor` and `app.reason`, so the row the trigger writes carries who and
--     why, and then asserts that exactly one row exists per reverted row, that no
--     audit row names a row this migration did not revert, and that no row in the
--     four tables is left claiming `verified` without attribution. A failed
--     assertion raises, and the whole migration rolls back.
--
--   * It changes nothing on a database built from today's migrations and seed:
--     those 18 rows are already `unverified`, so the predicate matches nothing
--     and 0 audit rows are written. That is the measured state on a fresh
--     postgres:16 (18 rows in the four tables, 0 carrying the debt); the
--     5 / 5 / 4 / 4 split is what a database that ran the pre-0010 seed carries.
--     Both states are measured, with the queries and their output, in the pull
--     request that carries this file.
--
--   * It does not validate the four NOT VALID checks. `VALIDATE CONSTRAINT` is a
--     full-table scan that no down migration can undo, and this migration's down
--     is a documented no-op; validating them is a separate change with its own
--     plan, taken when nothing else can write the shape they refuse.
--
-- Why not `fn_approve_verified`
--
--   That function (0012) is the only door to `verified`, and this migration walks
--   the other way. Demoting a row does not need the approval route:
--   `vdv_require_approval` lets any write through whose new level is not
--   `verified`, and `verification_status_audit` records the change either way. No
--   row is written as `verified` here, so no approval is bypassed and the rule
--   "no direct 'verified' writes, fn_approve_verified is the only path" still
--   holds: a row this migration demotes can only become `verified` again through
--   that function, by a reviewer, with a source.

-- ---------------------------------------------------------------------------
-- 1. Capture, before anything changes, exactly the rows this migration reverts.
-- ---------------------------------------------------------------------------
CREATE TEMP TABLE m1_debt_rows (
  table_name text NOT NULL,
  record_id  uuid NOT NULL,
  PRIMARY KEY (table_name, record_id)
);

-- The trail is append-only, so a second run of this migration must not count the
-- rows the first run wrote. `verification_audit.id` is a bigserial: everything
-- above this watermark was written after this point, by this migration.
CREATE TEMP TABLE m1_debt_audit_watermark AS
SELECT coalesce(max(id), 0) AS id FROM public.verification_audit;

INSERT INTO m1_debt_rows (table_name, record_id)
SELECT 'engine_configurations', id FROM public.engine_configurations
 WHERE verification_status = 'verified' AND verified_by IS NULL AND verified_at IS NULL
UNION ALL
SELECT 'vehicle_configurations', id FROM public.vehicle_configurations
 WHERE verification_status = 'verified' AND verified_by IS NULL AND verified_at IS NULL
UNION ALL
SELECT 'dimensions', id FROM public.dimensions
 WHERE verification_status = 'verified' AND verified_by IS NULL AND verified_at IS NULL
UNION ALL
SELECT 'vehicle_specifications', id FROM public.vehicle_specifications
 WHERE verification_status = 'verified' AND verified_by IS NULL AND verified_at IS NULL;

-- ---------------------------------------------------------------------------
-- 2. Say who and why, so the audit row the trigger writes is attributed. Empty
--    strings are what the trigger reads as "not set" (nullif(..., '')), so the
--    session is left the way it was found.
-- ---------------------------------------------------------------------------
SELECT set_config('app.actor', 'system:migration-0027', false);
SELECT set_config(
  'app.reason',
  'M1 debt: the pre-0010 seed wrote this row verified with no verified_by and no verified_at. '
  'Order 056 (WP42) demotes it to unverified, because a claim with no attribution is not a '
  'verification. It can only be verified again through fn_approve_verified, by a reviewer, with a source.',
  false
);

-- ---------------------------------------------------------------------------
-- 3. Demote exactly the captured ids, one statement per table so the notice can
--    report the per-table count.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_table text;
  v_count integer;
BEGIN
  FOREACH v_table IN ARRAY ARRAY[
    'engine_configurations', 'vehicle_configurations', 'dimensions', 'vehicle_specifications'
  ] LOOP
    EXECUTE format(
      'UPDATE public.%I t SET verification_status = ''unverified'' '
      'FROM m1_debt_rows c WHERE c.table_name = %L AND t.id = c.record_id',
      v_table, v_table
    );
    GET DIAGNOSTICS v_count = ROW_COUNT;
    RAISE NOTICE '0027: % row(s) demoted in %', v_count, v_table;
  END LOOP;
END $$;

SELECT set_config('app.actor', '', false);
SELECT set_config('app.reason', '', false);

-- ---------------------------------------------------------------------------
-- 4. Prove it: one audit row per reverted row, no audit row for anything else,
--    and nothing left in the four tables claiming verified without attribution.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_captured integer;
  v_audited  integer;
  v_doubled  integer;
  v_foreign  integer;
  v_left     integer;
BEGIN
  SELECT count(*) INTO v_captured FROM m1_debt_rows;

  SELECT count(*) INTO v_audited
    FROM public.verification_audit
   WHERE id > (SELECT id FROM m1_debt_audit_watermark)
     AND reviewer = 'system:migration-0027'
     AND old_status = 'verified'
     AND new_status = 'unverified';

  IF v_audited <> v_captured THEN
    RAISE EXCEPTION
      '0027: % row(s) carried the M1 debt but % audit row(s) were written; the trail and the change disagree, so nothing is kept',
      v_captured, v_audited
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*) INTO v_doubled
    FROM (
      SELECT table_name, record_id
        FROM public.verification_audit
       WHERE id > (SELECT id FROM m1_debt_audit_watermark)
         AND reviewer = 'system:migration-0027'
       GROUP BY table_name, record_id
      HAVING count(*) > 1
    ) d;

  IF v_doubled > 0 THEN
    RAISE EXCEPTION '0027: % record(s) carry more than one audit row from this migration', v_doubled
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*) INTO v_foreign
    FROM public.verification_audit va
   WHERE va.id > (SELECT id FROM m1_debt_audit_watermark)
     AND va.reviewer = 'system:migration-0027'
     AND NOT EXISTS (
       SELECT 1 FROM m1_debt_rows c
        WHERE c.table_name = va.table_name AND c.record_id = va.record_id
     );

  IF v_foreign > 0 THEN
    RAISE EXCEPTION '0027: % audit row(s) name a record this migration did not revert', v_foreign
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT count(*) INTO v_left
    FROM (
      SELECT 1 FROM public.engine_configurations
       WHERE verification_status = 'verified' AND verified_by IS NULL
      UNION ALL
      SELECT 1 FROM public.vehicle_configurations
       WHERE verification_status = 'verified' AND verified_by IS NULL
      UNION ALL
      SELECT 1 FROM public.dimensions
       WHERE verification_status = 'verified' AND verified_by IS NULL
      UNION ALL
      SELECT 1 FROM public.vehicle_specifications
       WHERE verification_status = 'verified' AND verified_by IS NULL
    ) s;

  IF v_left > 0 THEN
    RAISE EXCEPTION
      '0027: % row(s) still claim verified with no verified_by after the backfill', v_left
      USING ERRCODE = 'check_violation';
  END IF;

  RAISE NOTICE '0027: % row(s) reverted, % audit row(s) written, 0 row(s) left claiming verified without attribution',
    v_captured, v_audited;
END $$;

DROP TABLE m1_debt_rows;
DROP TABLE m1_debt_audit_watermark;

-- Down Migration
-- ---------------------------------------------------------------------------
-- Deliberately a no-op, and not a placeholder for work left undone.
--
-- The change this migration makes cannot be undone without inventing data. Going
-- back means writing `verified` on rows whose only claim to that level was the
-- old seed's word: there is no `verified_by` to restore, no `verified_at` to
-- restore, and no source that a reviewer ever checked, because the seed never
-- had one. A down migration that re-verified them would have to write an
-- attribution nobody made - the exact defect 0010 documented, 0012 refused to
-- backfill, and this migration exists to remove - and it would write it through
-- a path that `fn_approve_verified` (0012) does not allow.
--
-- The audit rows stay as well: `verification_audit` is append-only (D4), so the
-- record of the demotion is permanent whatever the schema does next. A database
-- that needs those rows verified again does it the only way the schema allows:
-- a reviewer, a source, and fn_approve_verified.
--
-- The statement below is a real statement so the down direction runs clean on
-- every database, including the empty one the rollback test builds; it changes
-- nothing.
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  RAISE NOTICE '0027 down: no-op by design - a demotion cannot be reversed without inventing an attribution';
END $$;
