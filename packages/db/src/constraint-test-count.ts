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
 * direct row, WP44 (0028) added two calls for the fitment provenance rule, WP50
 * (0041) added four for the seat, door and top-speed ranges, and WP61 (0030) added
 * three for the Egyptian-model scope, so the file declares 163 and produces 165
 * rows.
 */
export const CONSTRAINT_TESTS_EXPECTED = 165;
