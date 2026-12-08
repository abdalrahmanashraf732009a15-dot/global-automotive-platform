import test from 'node:test';
import assert from 'node:assert/strict';

import {
  manifestSha256,
  sha256,
  verifyBatch,
  type BatchFile,
  type BatchManifest,
} from './batch.js';

const FILE = 'data/vehicles/toyota/corolla.json';
const TEXT = JSON.stringify({
  make: 'toyota',
  model: 'Corolla',
  market: 'Saudi Arabia',
  sources: [{ url: 'https://toyota.example/corolla', retrieved_at: '2026-12-04' }],
  variants: [{ name: 'XLI' }, { name: 'GLI' }],
});

function entry(overrides: Partial<BatchFile> = {}): BatchFile {
  return {
    path: FILE,
    sha256: sha256(TEXT),
    make: 'toyota',
    model: 'Corolla',
    market: 'Saudi Arabia',
    retrievedAt: '2026-12-04',
    sources: ['https://toyota.example/corolla'],
    rows: 2,
    ...overrides,
  };
}

function manifest(files: BatchFile[]): BatchManifest {
  return { id: 'batch-test', description: 'test', createdAt: '2026-12-07', files };
}

const readOne = (path: string) => (path === FILE ? TEXT : null);

test('a batch whose tree matches the manifest passes', () => {
  const check = verifyBatch(manifest([entry()]), readOne, [FILE]);
  assert.equal(check.ok, true);
  assert.deepEqual(check.problems, []);
  assert.deepEqual(check.totals, { files: 1, rows: 2 });
});

test('a file edited after the manifest was written is refused', () => {
  const edited = TEXT.replace('GLI', 'GLI Plus');
  const check = verifyBatch(manifest([entry()]), (p) => (p === FILE ? edited : null));
  assert.equal(check.ok, false);
  assert.deepEqual(
    check.problems.map((p) => p.code),
    ['file_changed'],
  );
});

test('a file that is not in the tree is refused', () => {
  const check = verifyBatch(manifest([entry()]), () => null);
  assert.equal(check.ok, false);
  assert.deepEqual(
    check.problems.map((p) => p.code),
    ['file_missing'],
  );
});

test('a manifest with no files is refused', () => {
  const check = verifyBatch(manifest([]), readOne);
  assert.equal(check.ok, false);
  assert.equal(check.problems[0].code, 'manifest_empty');
});

test('a row count that disagrees with the file is refused', () => {
  const check = verifyBatch(manifest([entry({ rows: 3 })]), readOne);
  assert.equal(check.ok, false);
  assert.deepEqual(
    check.problems.map((p) => p.code),
    ['row_count_changed'],
  );
});

test('a file outside the batch is refused, so nothing goes in unreviewed', () => {
  const other = 'data/vehicles/toyota/camry.json';
  const check = verifyBatch(manifest([entry()]), readOne, [FILE, other]);
  assert.equal(check.ok, false);
  assert.deepEqual(
    check.problems.map((p) => p.code),
    ['unlisted_file'],
  );
  assert.equal(check.problems[0].path, other);
});

test('a manifest without a source url or a retrieval date is refused', () => {
  const check = verifyBatch(manifest([entry({ sources: [], retrievedAt: null })]), readOne);
  assert.equal(check.ok, false);
  const codes = check.problems.map((p) => p.code);
  assert.ok(codes.includes('source_missing'));
  assert.ok(codes.includes('retrieved_at_missing'));
  assert.ok(check.problems.every((p) => p.path === FILE));
});

test('the same car twice in one market is refused', () => {
  const second = entry({ path: 'data/vehicles/toyota/corolla-2025.json' });
  const check = verifyBatch(manifest([entry(), second]), (p) => (p === FILE ? TEXT : TEXT));
  assert.equal(check.ok, false);
  assert.ok(check.problems.some((p) => p.code === 'duplicate_identity'));
});

test('the same file listed twice is refused', () => {
  const check = verifyBatch(manifest([entry(), entry()]), readOne);
  assert.equal(check.ok, false);
  assert.deepEqual(
    check.problems.map((p) => p.code),
    ['duplicate_path'],
  );
});

test('a file that no longer parses is refused', () => {
  const broken = TEXT.slice(0, 20);
  const check = verifyBatch(manifest([entry({ sha256: sha256(broken) })]), () => broken);
  assert.equal(check.ok, false);
  assert.deepEqual(
    check.problems.map((p) => p.code),
    ['file_unreadable'],
  );
});

test('the manifest hash covers the data and not the batch name', () => {
  const a = manifest([entry()]);
  const b = { ...a, id: 'renamed', description: 'something else' };
  const c = manifest([entry({ rows: 9 })]);
  assert.equal(manifestSha256(a), manifestSha256(b));
  assert.notEqual(manifestSha256(a), manifestSha256(c));
  assert.equal(manifestSha256(a).length, 64);
});
