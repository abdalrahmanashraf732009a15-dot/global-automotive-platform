import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SOURCES, getSource, sourcesRequiringLicenceRecord } from './source-registry.js';

test('every registered source has an https url, a licence and its terms', () => {
  assert.ok(SOURCES.length > 0);
  for (const source of SOURCES) {
    assert.ok(source.url.startsWith('https://'), source.key);
    assert.ok(source.license.length > 0, source.key);
    assert.ok(source.terms.length > 0, source.key);
  }
});

test('a source is returned by key', () => {
  assert.equal(getSource('nhtsa-vpic').url, 'https://vpic.nhtsa.dot.gov/api/');
});

test('an unregistered source is refused, not silently allowed', () => {
  assert.throws(() => getSource('some-scraper'), /unknown source/);
});

test('every source states whether its terms must be recorded as a licence row', () => {
  for (const source of SOURCES) {
    assert.equal(typeof source.licence.record, 'boolean', source.key);
    assert.ok(source.licence.licenseType.length > 0, source.key);
    assert.ok(source.licence.recordNotes.length > 0, source.key);
  }
  const requiring = sourcesRequiringLicenceRecord();
  assert.ok(requiring.includes('https://vpic.nhtsa.dot.gov/api/'));
  assert.ok(!requiring.includes('https://commons.wikimedia.org/w/api.php'));
});
