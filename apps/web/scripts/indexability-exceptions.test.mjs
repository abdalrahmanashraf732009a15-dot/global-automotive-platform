import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  judgeIndexability,
  loadIndexabilityExceptions,
  parseIndexabilityExceptions,
} from './indexability-exceptions.mjs';

const entry = (over = {}) => ({
  path: '/ar/studio',
  reason: 'experimental',
  review_when: 'launch conditions met',
  approved_by: 'Supervisor',
  approved_at: '2026-12-14',
  ...over,
});

const yaml = (...entries) =>
  [
    'exceptions:',
    ...entries.flatMap((e) =>
      [
        e.path === undefined ? null : `  - path: ${e.path}`,
        e.reason === undefined ? null : `    reason: ${JSON.stringify(e.reason)}`,
        e.review_when === undefined ? null : `    review_when: ${JSON.stringify(e.review_when)}`,
        e.approved_by === undefined ? null : `    approved_by: ${e.approved_by}`,
        e.approved_at === undefined ? null : `    approved_at: ${e.approved_at}`,
      ].filter((l) => l !== null),
    ),
  ].join('\n');

test('the three cases the gate must tell apart', () => {
  const exceptions = new Map([['/ar/studio', entry()]]);
  const approved = judgeIndexability({
    path: '/ar/studio',
    crawlable: [0, 0, 0, 0, 0],
    exceptions,
  });
  assert.equal(approved.pass, true);
  assert.equal(approved.excepted, true);

  const stale = judgeIndexability({ path: '/ar/studio', crawlable: [1, 1, 1, 1, 1], exceptions });
  assert.equal(stale.pass, false);
  assert.match(stale.message, /stale exception/);

  const unapproved = judgeIndexability({
    path: '/en/studio',
    crawlable: [0, 0, 0, 0, 0],
    exceptions,
  });
  assert.equal(unapproved.pass, false);
  assert.match(unapproved.message, /no approved exception/);

  const indexable = judgeIndexability({ path: '/ar', crawlable: [1, 1, 1, 1, 1], exceptions });
  assert.equal(indexable.pass, true);
  assert.equal(indexable.excepted, false);
});

test('an exception never hides a second SEO defect', () => {
  const exceptions = new Map([['/ar/studio', entry()]]);
  const verdict = judgeIndexability({
    path: '/ar/studio',
    crawlable: [0, 0, 0, 0, 0],
    otherSeoFailures: ['meta-description'],
    exceptions,
  });
  assert.equal(verdict.pass, false);
  assert.match(verdict.message, /meta-description/);
});

test('a reading that is missing cannot approve or reject silently', () => {
  const exceptions = new Map();
  assert.equal(judgeIndexability({ path: '/ar', crawlable: [null, null], exceptions }).pass, false);
});

test('every entry must carry the approved fields', () => {
  for (const field of ['path', 'reason', 'review_when', 'approved_by', 'approved_at']) {
    const broken = { ...entry(), [field]: undefined };
    // A missing path leaves the entry with no "- path:" line, which the reader
    // rejects before it can name a field; every other field is named exactly.
    const expected =
      field === 'path'
        ? /unrecognised line|must start with "- path:"/
        : new RegExp(`missing required field "${field}"`);
    assert.throws(
      () => parseIndexabilityExceptions(yaml(broken)),
      expected,
      `expected a missing ${field} to fail`,
    );
  }
});

test('an entry with an unknown field fails instead of being half-read', () => {
  const text = `${yaml(entry())}\n    approved: yes`;
  assert.throws(() => parseIndexabilityExceptions(text), /unknown field "approved"/);
});

test('a duplicate path and a malformed date fail', () => {
  assert.throws(() => parseIndexabilityExceptions(yaml(entry(), entry())), /listed twice/);
  assert.throws(
    () => parseIndexabilityExceptions(yaml(entry({ approved_at: '14-12-2026' }))),
    /YYYY-MM-DD/,
  );
});

test('a line the reader does not understand fails the gate', () => {
  assert.throws(
    () => parseIndexabilityExceptions(`${yaml(entry())}\n  - note: not allowed`),
    /must start with "- path:"/,
  );
  assert.throws(() => parseIndexabilityExceptions('# only a comment\n'), /no "exceptions:" key/);
  assert.throws(() => parseIndexabilityExceptions('just a comment\n'), /expected "exceptions:"/);
});

test('the repository file lists exactly the two studio paths', () => {
  const file = fileURLToPath(
    new URL('../../../.gate-config/indexability-exceptions.yaml', import.meta.url),
  );
  const exceptions = loadIndexabilityExceptions(file);
  assert.deepEqual([...exceptions.keys()].sort(), ['/ar/studio', '/en/studio']);
  for (const e of exceptions.values()) {
    assert.equal(e.approved_by, 'Supervisor');
    assert.equal(e.approved_at, '2026-12-14');
  }
});
