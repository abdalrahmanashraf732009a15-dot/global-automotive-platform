import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import {
  isAppendOnlyViolation,
  parseValidateArgs,
  sourceLicenceProblem,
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

test('check 14 accepts a source only when it has a url and a licence record', () => {
  assert.equal(
    sourceLicenceProblem({
      url: 'https://example.test/doc.pdf',
      license_id: 'l-1',
      licenceRowExists: true,
    }),
    null,
  );
  assert.equal(
    sourceLicenceProblem({ url: null, license_id: 'l-1', licenceRowExists: true }),
    'no url',
  );
  assert.equal(
    sourceLicenceProblem({ url: '   ', license_id: 'l-1', licenceRowExists: true }),
    'no url',
  );
  assert.equal(
    sourceLicenceProblem({
      url: 'https://example.test/doc.pdf',
      license_id: null,
      licenceRowExists: false,
    }),
    'no licence record',
  );
  assert.equal(
    sourceLicenceProblem({
      url: 'https://example.test/doc.pdf',
      license_id: 'l-1',
      licenceRowExists: false,
    }),
    'licence row missing',
  );
});

test('a notes string is not a licence record: the seven seeded sources carry a real one', () => {
  const data = JSON.parse(
    readFileSync(new URL('../../packages/db/seed/vehicles.json', import.meta.url), 'utf8'),
  ) as {
    sources: Record<
      string,
      {
        url: string;
        licence: {
          licenseType: string;
          publisher: string;
          commercialUseAllowed: boolean;
          evidence: string;
        };
      }
    >;
    vehicles: { key: string; sourceKeys: string[] }[];
  };
  const keys = Object.keys(data.sources);
  assert.equal(keys.length, 7);
  for (const key of keys) {
    const source = data.sources[key];
    assert.equal(source.licence.licenseType, 'proprietary-source', key);
    assert.equal(source.licence.commercialUseAllowed, false, key);
    assert.ok(source.licence.publisher.length > 0, key);
    // The evidence has to name the publisher and the document it was read from, or it is a label.
    assert.ok(source.licence.evidence.includes(source.licence.publisher), key);
    assert.ok(source.licence.evidence.includes(source.url), key);
    assert.match(source.licence.evidence, /Read \d{4}-\d{2}-\d{2}/, key);
  }
  for (const vehicle of data.vehicles) {
    assert.ok(vehicle.sourceKeys.length > 0, vehicle.key);
    for (const sourceKey of vehicle.sourceKeys) {
      assert.ok(sourceKey in data.sources, `${vehicle.key} cites unknown source ${sourceKey}`);
    }
  }
});
