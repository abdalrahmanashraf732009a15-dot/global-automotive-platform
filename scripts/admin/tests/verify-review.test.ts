/**
 * The WP43 gate, exercised without a database.
 *
 * The bug this file exists for: the gate's second check read `verified = 0`, so the first
 * model a reviewer approved from the console turned a correct database into a failing
 * build. A gate that fails on the feature it protects is a gate people switch off, and the
 * first thing this file proves is that a legitimate approval passes.
 *
 * The other cases are the ones the gate must still refuse: a verified row with no reviewer,
 * with no audit row, approved by ADR-0022's bootstrap actor, a status column that defaults
 * to `verified`, an insert that lands verified, a guard that lets a plain UPDATE through,
 * and a catalogue that is not all in the database. Each one is a real defect the gate is
 * the last line of defence for, and none of them is "somebody approved a model".
 *
 * The SQL is real and stays in `verify-review.ts`; what is faked here is the database's
 * answers, so a check whose SQL changes shape fails loudly with "fake db: unhandled query"
 * rather than passing quietly.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { importPathVerdict, verifyReview, type GateResult } from '../verify-review.js';

interface FakeState {
  /** How many of the catalogue's slugs have a `vehicle_models` row. */
  catalogueRows: number;
  /** How many of those rows are verified — a person approved each one. */
  verified: number;
  /** Of the verified rows, how many lack `verified_by` or `verified_at`. */
  unattributed: number;
  /** Of the verified rows, how many carry a qualifying approval audit row. */
  audited: number;
  /** Audit rows for `vehicle_models` at confidence >= 90 with a reviewer. */
  auditRows: number;
  /** `pg_get_expr()` of the `verification_status` default. */
  defaultExpression: string;
  /** Whether an insert that names no status lands `verified`. */
  insertLandsVerified: boolean;
  /** Whether the guard refuses a plain `UPDATE ... SET verification_status = 'verified'`. */
  guardRefuses: boolean;
  /** Whether `fn_approve_verified` produces an attributed, audited row. */
  functionAccepts: boolean;
  /** Unattributed verified rows in a guarded table, keyed by table name. */
  guardedUnaudited: Record<string, number>;
  /** The reviewer rows the per-table query returns (it takes no table parameter). */
  reviewers: { email: string | null; count: string }[];
}

const HUMAN = 'reviewer@vision.internal';
const BOOTSTRAP = 'system-bootstrap@vision.internal';

function state(overrides: Partial<FakeState> = {}): FakeState {
  return {
    catalogueRows: 301,
    verified: 0,
    unattributed: 0,
    audited: 0,
    auditRows: 0,
    defaultExpression: "'unverified'::verification_status",
    insertLandsVerified: false,
    guardRefuses: true,
    functionAccepts: true,
    guardedUnaudited: {},
    reviewers: [],
    ...overrides,
  };
}

/** A `DbClient` that answers the gate's statements from `state`. */
function fakeDb(input: FakeState) {
  const answers: { sql: string; values: unknown[] }[] = [];
  const count = (n: number) => ({ rows: [{ count: String(n) }] });

  const query = async (text: string, values: unknown[] = []) => {
    const sql = text.replace(/\s+/g, ' ').trim();
    answers.push({ sql, values });

    if (sql === 'BEGIN' || sql === 'ROLLBACK') return { rows: [] };
    if (sql.includes('pg_attrdef')) return { rows: [{ default: input.defaultExpression }] };
    if (sql.includes('FROM brands ORDER BY created_at'))
      return { rows: [{ brand_id: 'brand-1', source_id: 'source-1', reviewer: 'user-1' }] };
    if (sql.includes('RETURNING verification_status'))
      return {
        rows: [{ verification_status: input.insertLandsVerified ? 'verified' : 'unverified' }],
      };
    if (sql.includes('RETURNING id')) return { rows: [{ id: 'scratch-1' }] };
    if (sql.includes("SET verification_status = 'verified'")) {
      if (!input.guardRefuses) return { rows: [] };
      const error = new Error(
        'Use fn_approve_verified to mark a row verified or change its verification attribution',
      ) as Error & { code: string };
      error.code = '42501';
      throw error;
    }
    if (sql.includes('SELECT fn_approve_verified')) return { rows: [] };
    if (sql.includes('SELECT m.verification_status, m.verified_by')) {
      return {
        rows: [
          input.functionAccepts
            ? { verification_status: 'verified', verified_by: 'user-1', audited: '1' }
            : { verification_status: 'unverified', verified_by: null, audited: '0' },
        ],
      };
    }
    if (sql.includes('FROM public.') && sql.includes('NOT EXISTS')) {
      const table = String(values[0] ?? '');
      return count(input.guardedUnaudited[table] ?? 0);
    }
    if (sql.includes('FROM vehicle_models m') && sql.includes('EXISTS'))
      return count(input.audited);
    if (sql.includes('FROM verification_audit') && sql.includes("new_status = 'verified'"))
      return count(input.auditRows);
    if (sql.includes('LEFT JOIN users')) return { rows: input.reviewers };
    if (sql.includes('verified_by IS NULL OR verified_at IS NULL'))
      return count(input.unattributed);
    if (sql.includes('slug = ANY') && sql.includes("verification_status = 'verified'"))
      return count(input.verified);
    if (sql.includes('slug = ANY')) return count(input.catalogueRows);

    throw new Error(`fake db: unhandled query — ${sql}`);
  };

  return {
    answers,
    connect: async () => {},
    end: async () => {},
    query,
  };
}

async function run(overrides: Partial<FakeState> = {}): Promise<GateResult> {
  const db = fakeDb(state(overrides));
  // The fake implements the two calls the gate makes; the rest of DbClient is unused here.
  return verifyReview(db as never);
}

const failed = (result: GateResult) => result.checks.filter((check) => !check.passed);

test('a fresh import passes every check', async () => {
  const result = await run();
  assert.deepEqual(failed(result), []);
  assert.equal(result.passed, true);
  assert.equal(result.models.verified, 0);
});

test('the first legitimate approval does not fail the gate (the WP43 bug)', async () => {
  const result = await run({
    verified: 1,
    audited: 1,
    auditRows: 1,
    reviewers: [{ email: HUMAN, count: '1' }],
  });
  assert.deepEqual(failed(result), []);
  assert.equal(result.passed, true);
  assert.equal(result.models.verified, 1);
  assert.equal(result.models.audited, 1);
});

test('several approved models pass, and the count is reported rather than judged', async () => {
  const result = await run({
    verified: 5,
    audited: 5,
    auditRows: 6,
    reviewers: [{ email: HUMAN, count: '5' }],
  });
  assert.deepEqual(failed(result), []);
  assert.equal(result.models.verified, 5);
});

test('a verified model with no reviewer or no date fails', async () => {
  const result = await run({
    verified: 1,
    unattributed: 1,
    audited: 1,
    auditRows: 1,
    reviewers: [{ email: HUMAN, count: '1' }],
  });
  assert.equal(result.passed, false);
  assert.match(failed(result)[0]?.name ?? '', /reviewer and the day/);
});

test('a verified model with no approval audit row fails', async () => {
  const result = await run({
    verified: 1,
    audited: 0,
    auditRows: 0,
    reviewers: [{ email: HUMAN, count: '1' }],
  });
  assert.equal(result.passed, false);
  assert.match(failed(result)[0]?.name ?? '', /approval audit row/);
});

test('a verified row in a guarded table with no audit row fails', async () => {
  const result = await run({ guardedUnaudited: { products: 2 } });
  assert.equal(result.passed, false);
  assert.match(failed(result)[0]?.name ?? '', /zero verified rows in any guarded table/);
});

test('a bootstrap approval of a catalogue model fails, whatever its audit row says', async () => {
  const result = await run({
    verified: 1,
    audited: 1,
    auditRows: 1,
    reviewers: [{ email: BOOTSTRAP, count: '1' }],
  });
  assert.equal(result.passed, false);
  assert.match(failed(result)[0]?.detail ?? '', /asset_licenses only/);
});

test('a status column that defaults to verified fails', async () => {
  const result = await run({ defaultExpression: "'verified'::verification_status" });
  assert.equal(result.passed, false);
  assert.match(failed(result)[0]?.name ?? '', /import path/);
});

test('an insert that lands verified fails', async () => {
  const result = await run({ insertLandsVerified: true });
  assert.equal(result.passed, false);
  assert.match(failed(result)[0]?.detail ?? '', /something promotes a row the import writes/);
});

test('a guard that accepts a plain UPDATE fails', async () => {
  const result = await run({ guardRefuses: false });
  assert.equal(result.passed, false);
  assert.match(failed(result)[0]?.detail ?? '', /the guard is not attached/);
});

test('a function path that produces no audited row fails', async () => {
  const result = await run({ functionAccepts: false });
  assert.equal(result.passed, false);
  assert.match(failed(result)[0]?.detail ?? '', /did not produce an audited row/);
});

test('a catalogue that is not all in the database fails', async () => {
  const result = await run({ catalogueRows: 300 });
  assert.equal(result.passed, false);
  assert.match(failed(result)[0]?.name ?? '', /every catalogue model is in the database/);
});

test('importPathVerdict: a missing default is a failure, not a pass', () => {
  const verdict = importPathVerdict({
    defaultExpression: null,
    insertedStatus: 'unverified',
    failure: null,
  });
  assert.equal(verdict.passed, false);
  assert.match(verdict.detail, /not 'unverified'/);
});

test('importPathVerdict: a scratch insert that could not run is a failure', () => {
  const verdict = importPathVerdict({
    defaultExpression: "'unverified'::verification_status",
    insertedStatus: null,
    failure: 'permission denied for table vehicle_models',
  });
  assert.equal(verdict.passed, false);
  assert.match(verdict.detail, /cannot prove the import path/);
});
