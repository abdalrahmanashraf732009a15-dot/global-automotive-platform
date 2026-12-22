import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  REGISTERED_SOURCE_NAMES,
  publicSourceName,
} from '../../../apps/api/src/parts/source-allowlist.js';
import { SOURCES, getSource } from '../provenance.js';

test('the allowlist is the import registry, name for name', () => {
  const registered = SOURCES.map((source) => source.name).sort();
  assert.deepEqual([...REGISTERED_SOURCE_NAMES].sort(), registered);
});

test('a registered source is shown under its registered name', () => {
  const ngk = SOURCES.find((source) => source.key === 'ngk-catalogue-2026');
  assert.ok(ngk);
  assert.equal(publicSourceName(ngk.name), ngk.name);
});

test('a name that says it is a fixture, preview, test or dummy is never shown', () => {
  for (const name of [
    'Fixture preview catalogue',
    'Preview fixture: drum brakes',
    'test source',
    'Dummy catalogue',
    'sample feed',
    'placeholder source',
  ]) {
    assert.equal(publicSourceName(name), null, name);
  }
});

test('a name that is not registered is not shown, and does not throw', () => {
  assert.equal(publicSourceName('ATE drum brakes catalogue 2026'), null);
  assert.equal(publicSourceName(''), null);
  assert.equal(publicSourceName(null), null);
});

test('the importer path refuses an unregistered or self-declared-fixture source before it writes', () => {
  // getSource() is what the importer calls to resolve a row's source before its
  // INSERT; it throws, so no row is written, and nothing here touches a database.
  assert.throws(() => getSource('fixture'), /unregistered source "fixture"/);
  assert.throws(() => getSource('preview'), /unregistered source "preview"/);
  assert.throws(() => getSource(''), /unregistered source/);
  for (const source of SOURCES) {
    assert.equal(getSource(source.key).name, source.name);
  }
});
