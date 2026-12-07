// Unit tests for the dataset-root resolver that completenessByModel depends on.
// Run with: node --test --experimental-strip-types
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { completenessByModel, completenessStatus, findDataDir } from '../src/lib/completeness.ts';

const repoRoot = new URL('../../../', import.meta.url).pathname;

test('finds the dataset from the app directory', () => {
  assert.equal(findDataDir(join(repoRoot, 'apps/web')), join(repoRoot, 'data'));
});

test('finds the dataset from the repository root', () => {
  assert.equal(findDataDir(repoRoot), join(repoRoot, 'data'));
});

test('fails with the paths it tried instead of returning an empty map', () => {
  const nowhere = mkdtempSync(join(tmpdir(), 'no-dataset-'));
  assert.throws(() => findDataDir(nowhere), /dataset root not found: .*Set GAP_DATA_DIR/s);
});

test('an explicit GAP_DATA_DIR wins, and a wrong one is an error', () => {
  assert.equal(findDataDir('/tmp', join(repoRoot, 'data')), join(repoRoot, 'data'));
  assert.throws(() => findDataDir('/tmp', '/tmp'), /GAP_DATA_DIR=.* is not a dataset directory/);
});

test('a missing dataset leaves /cars with an empty map instead of an error', () => {
  const nowhere = mkdtempSync(join(tmpdir(), 'no-dataset-'));
  const before = process.env.GAP_DATA_DIR;
  process.env.GAP_DATA_DIR = nowhere;
  try {
    assert.deepEqual(completenessByModel(), {});
    const status = completenessStatus();
    assert.equal(status.ok, false);
    assert.match(status.reason, /is not a dataset directory/);
  } finally {
    if (before === undefined) delete process.env.GAP_DATA_DIR;
    else process.env.GAP_DATA_DIR = before;
  }
});

test('with the dataset present the map carries every model at the schema size', () => {
  const before = process.env.GAP_DATA_DIR;
  process.env.GAP_DATA_DIR = join(repoRoot, 'data');
  try {
    const models = completenessByModel();
    const schema = JSON.parse(readFileSync(join(repoRoot, 'data/schema/fields.json'), 'utf8'));
    const keys = Object.keys(models);
    assert.ok(keys.length > 0, 'the committed dataset should produce at least one model');
    for (const key of keys) {
      assert.match(key, /^[^|]+\|[^|]+$/, 'keys are make|model, lowercased');
      assert.equal(models[key].total, schema.fields.length);
      assert.ok(models[key].filled <= models[key].total);
    }
    // one key read straight off disk, so the test proves the parse and not just the count
    const make = readdirSync(join(repoRoot, 'data/vehicles'), { withFileTypes: true }).find((d) =>
      d.isDirectory(),
    ).name;
    const file = readdirSync(join(repoRoot, 'data/vehicles', make)).find((f) =>
      f.endsWith('.json'),
    );
    const model = JSON.parse(readFileSync(join(repoRoot, 'data/vehicles', make, file), 'utf8'));
    assert.ok(keys.includes(`${model.make.toLowerCase()}|${model.model.toLowerCase()}`));
  } finally {
    if (before === undefined) delete process.env.GAP_DATA_DIR;
    else process.env.GAP_DATA_DIR = before;
  }
});
