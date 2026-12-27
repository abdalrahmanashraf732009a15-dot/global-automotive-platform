/**
 * How many rows packages/db/tests/constraint_tests.sql must produce: one per
 * expect_reject / expect_accept / expect_reject_msg call, plus the one row the
 * partial-index test inserts directly.
 *
 * It lives here, in one place, because two runners assert it: test-constraints.ts
 * (the count it got) and test-mutations.ts (the count it got back after restoring
 * the triggers). When each file held its own copy, adding tests to the SQL left
 * the mutation runner failing on a stale number while the constraint runner passed.
 *
 * WP15 (0014) added 23 calls to the 99 the file already had, WP17 (0015) added 19
 * to those, WP28 (0025) added 11 to those, order 048 (0026) added two calls and one
 * direct row, WP44 (0028) added two calls for the fitment provenance rule, and WP50
 * (0041) added four for the seat, door and top-speed ranges, so the file declared
 * 160 and produced 162 rows. 0057 replaced 0008's one refusal with three assertions
 * on a single tuple (a category takes a second configuration, a stated body is a
 * second configuration, the same tuple twice is refused), so the file declares 162
 * and produces 164 rows.
 */
export const CONSTRAINT_TESTS_EXPECTED = 164;
