import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  isAppendOnlyViolation,
  parseValidateArgs,
  summariseManifests,
  type ManifestFile,
} from './validate-data.js';

function manifest(runId: string, created: number, skipped: number, failed = 0): ManifestFile {
  return {
    run_id: runId,
    started_at: `2026-12-13T10:00:0${created % 10}.000Z`,
    finished_at: `2026-12-13T10:00:1${created % 10}.000Z`,
    source: { key: 'nhtsa-vpic', id: 'source-id', url: 'https://vpic.nhtsa.dot.gov/api/' },
    years_requested: [2024, 2025],
    counts: { total_created: created, total_skipped: skipped, total_failed: failed },
    created: { manufacturers: [], brands: [], models: [] },
    skipped: { manufacturers: [], brands: [], models: [] },
    failed: [],
  };
}

test('the guard counts as working only when it raised its own refusal', () => {
  assert.equal(
    isAppendOnlyViolation({
      code: 'P0001',
      message:
        'verification_audit is append-only: UPDATE is refused; record a correction as a new row',
    }),
    true,
  );
  assert.equal(
    isAppendOnlyViolation({ code: '42501', message: 'append-only guard: permission denied' }),
    true,
  );
});

test('any other error is not the guard, and must not read as success', () => {
  assert.equal(isAppendOnlyViolation({ code: 'P0001', message: 'some other check failed' }), false);
  assert.equal(isAppendOnlyViolation({ code: '42P01', message: 'relation does not exist' }), false);
  assert.equal(isAppendOnlyViolation(new Error('append-only')), false);
  assert.equal(isAppendOnlyViolation(null), false);
  assert.equal(isAppendOnlyViolation(undefined), false);
});

test('a second run that creates nothing still counts as work done', () => {
  const totals = summariseManifests([manifest('a', 339, 0), manifest('b', 0, 339)]);
  assert.deepEqual(totals, { runs: 2, created: 339, skipped: 339, failed: 0 });
  assert.ok(totals.created + totals.skipped > 0);
});

test('the totals add up across every run, not just the last one', () => {
  const totals = summariseManifests([
    manifest('a', 5, 1),
    manifest('b', 2, 4),
    manifest('c', 0, 7),
  ]);
  assert.equal(totals.runs, 3);
  assert.equal(totals.created, 7);
  assert.equal(totals.skipped, 12);
});

test('an empty set of manifests reports zero, which the validator refuses', () => {
  assert.deepEqual(summariseManifests([]), { runs: 0, created: 0, skipped: 0, failed: 0 });
});

test('the validator is database-only unless --offline is passed', () => {
  const defaults = parseValidateArgs([]);
  assert.equal(defaults.offline, false);
  assert.match(defaults.manifestsDir, /data[\\/]ingestion-manifests$/);

  const offline = parseValidateArgs(['--offline', '--manifests-dir', '/tmp/somewhere']);
  assert.equal(offline.offline, true);
  assert.equal(offline.manifestsDir, '/tmp/somewhere');

  assert.equal(parseValidateArgs(['--manifests-dir']).offline, false);
});
