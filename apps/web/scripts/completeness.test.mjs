// Unit tests for the dataset-root resolver that completenessByModel depends on.
// Run with: node --test --experimental-strip-types
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { findDataDir } from '../src/lib/completeness.ts';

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
