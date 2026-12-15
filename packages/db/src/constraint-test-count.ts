/**
 * How many rows packages/db/tests/constraint_tests.sql must produce: one per
 * expect_reject / expect_accept / expect_reject_msg call, plus the one row the
 * partial-index test inserts directly.
 *
 * It lives here, in one place, because two runners assert it: test-constraints.ts
 * (the count it got) and test-mutations.ts (the count it got back after restoring
 * the triggers). When each file held its own copy, adding tests to the SQL left
 * the mutation runner failing on a stale number while the constraint runner passed.
 */
export const CONSTRAINT_TESTS_EXPECTED = 100;
