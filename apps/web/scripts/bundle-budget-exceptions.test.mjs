import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  judgeRoute,
  loadBundleBudgetExceptions,
  parseBundleBudgetExceptions,
} from './bundle-budget-exceptions.mjs';

const entry = (over = {}) => ({
  route: '/[locale]',
  limit: '122',
  reason: 'FeaturedVehicles added 16kB.',
  review_when: 'M2 WP12-WP23',
  approved_by: 'Supervisor',
  approved_at: '2026-12-15',
  ...over,
});

const yaml = (...entries) =>
  [
    'exceptions:',
    ...entries.flatMap((e) =>
      [
        e.route === undefined ? null : `  - route: ${e.route}`,
        e.limit === undefined ? null : `    limit: ${e.limit}`,
        e.reason === undefined ? null : `    reason: ${JSON.stringify(e.reason)}`,
        e.review_when === undefined ? null : `    review_when: ${JSON.stringify(e.review_when)}`,
        e.approved_by === undefined ? null : `    approved_by: ${e.approved_by}`,
        e.approved_at === undefined ? null : `    approved_at: ${e.approved_at}`,
      ].filter((l) => l !== null),
    ),
  ].join('\n');

test('the three verdicts the gate must tell apart', () => {
  const exceptions = new Map([['/[locale]', { ...entry(), limit: 122 }]]);
  const withinBaseline = judgeRoute({
    route: '/[locale]/cars',
    kb: 120,
    baseline: 120,
    allowance: 8,
    exceptions,
  });
  assert.equal(withinBaseline.pass, true);

  const overWithoutEntry = judgeRoute({
    route: '/[locale]/cars',
    kb: 129,
    baseline: 120,
    allowance: 8,
    exceptions,
  });
  assert.equal(overWithoutEntry.pass, false);

  const approved = judgeRoute({
    route: '/[locale]',
    kb: 122,
    baseline: 122,
    allowance: 8,
    exceptions,
  });
  assert.equal(approved.pass, true);
  assert.equal(approved.excepted, true);

  const overApproved = judgeRoute({
    route: '/[locale]',
    kb: 123,
    baseline: 122,
    allowance: 8,
    exceptions,
  });
  assert.equal(overApproved.pass, false);
  assert.match(overApproved.message, /approved 122 kB limit/);
});

test('an approved route is held to its limit, not to baseline plus allowance', () => {
  const exceptions = new Map([['/[locale]', { ...entry(), limit: 122 }]]);
  const verdict = judgeRoute({
    route: '/[locale]',
    kb: 129,
    baseline: 122,
    allowance: 8,
    exceptions,
  });
  assert.equal(verdict.pass, false);
  assert.equal(verdict.limit, 122);
});

test('a route with no baseline fails even when an exception names it', () => {
  const exceptions = new Map([
    ['/[locale]/new', { ...entry(), route: '/[locale]/new', limit: 200 }],
  ]);
  const verdict = judgeRoute({
    route: '/[locale]/new',
    kb: 150,
    baseline: undefined,
    allowance: 8,
    exceptions,
  });
  assert.equal(verdict.pass, false);
  assert.match(verdict.message, /no baseline/);
});

test('every entry must carry the approved fields', () => {
  for (const field of ['route', 'limit', 'reason', 'review_when', 'approved_by', 'approved_at']) {
    const broken = { ...entry(), [field]: undefined };
    const expected =
      field === 'route'
        ? /unrecognised line|must start with "- route:"/
        : new RegExp(`missing required field "${field}"`);
    assert.throws(
      () => parseBundleBudgetExceptions(yaml(broken)),
      expected,
      `expected a missing ${field} to fail`,
    );
  }
});

test('a limit that is not a positive number fails', () => {
  assert.throws(
    () => parseBundleBudgetExceptions(yaml(entry({ limit: 'lots' }))),
    /positive number/,
  );
  assert.throws(() => parseBundleBudgetExceptions(yaml(entry({ limit: '0' }))), /positive number/);
});

test('a malformed date, an unknown field and a duplicate route fail', () => {
  assert.throws(
    () => parseBundleBudgetExceptions(yaml(entry({ approved_at: '15-12-2026' }))),
    /YYYY-MM-DD/,
  );
  assert.throws(
    () => parseBundleBudgetExceptions(`${yaml(entry())}\n    note: extra`),
    /unknown field "note"/,
  );
  assert.throws(() => parseBundleBudgetExceptions(yaml(entry(), entry())), /listed twice/);
});

test('the repository file carries only the documented explicit limits', () => {
  const file = fileURLToPath(
    new URL('../../../.gate-config/bundle-budget-exceptions.yaml', import.meta.url),
  );
  const exceptions = loadBundleBudgetExceptions(file);
  assert.deepEqual(
    [...exceptions.keys()],
    ['/[locale]', '/[locale]/contact', '/[locale]/admin/parts', '/[locale]/sign-up'],
  );
  for (const [route, limit, approvedBy] of [
    ['/[locale]', 122, 'Supervisor'],
    ['/[locale]/contact', 117, 'Supervisor'],
    ['/[locale]/admin/parts', 121, 'روكي (executor, pending reviewer ratification)'],
    ['/[locale]/sign-up', 120, 'المراجع'],
  ]) {
    const entry = exceptions.get(route);
    assert.equal(entry.limit, limit);
    assert.equal(entry.approved_by, approvedBy);
    assert.ok(entry.review_when.length > 0);
  }
});
