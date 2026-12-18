import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CATEGORIES, PARENTS } from '../categories.js';
import { EXPECTED_CATEGORIES, validateCategories } from '../category-seeder.js';

describe('the 104 part categories', () => {
  it('passes every rule as committed', () => {
    const result = validateCategories(CATEGORIES);
    assert.deepEqual(result.errors, []);
    assert.equal(result.ok, true);
    assert.equal(CATEGORIES.length, EXPECTED_CATEGORIES);
  });

  it('names a real English article for every row, and says where its Arabic name came from', () => {
    for (const row of CATEGORIES) {
      assert.match(row.sourceUrl, /^https:\/\/en\.wikipedia\.org\/wiki\/\S+$/, row.code);
      if (row.sourceUrlAr === null) {
        assert.equal(row.nameSource, 'translated', row.code);
        continue;
      }
      assert.match(row.sourceUrlAr, /^https:\/\/ar\.wikipedia\.org\/wiki\/\S+$/, row.code);
      assert.equal(row.nameSource, 'wikipedia', row.code);
    }
  });

  it('refuses a row that calls a written Arabic name an article', () => {
    const row = CATEGORIES.find((candidate) => candidate.sourceUrlAr === null)!;
    const broken = [
      { ...row, nameSource: 'wikipedia' as const },
      ...CATEGORIES.filter((c) => c !== row),
    ];
    const result = validateCategories(broken);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('must be marked translated')));
  });

  it('refuses an Arabic article whose row is labelled as a translation', () => {
    const row = CATEGORIES.find((candidate) => candidate.sourceUrlAr !== null)!;
    const broken = [
      { ...row, nameSource: 'translated' as const },
      ...CATEGORIES.filter((c) => c !== row),
    ];
    const result = validateCategories(broken);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('must be marked wikipedia')));
  });

  it('refuses a row with no Arabic name', () => {
    const broken = [{ ...CATEGORIES[0]!, nameAr: '' }, ...CATEGORIES.slice(1)];
    const result = validateCategories(broken);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('no Arabic name')));
  });

  it('refuses a duplicate code and a duplicate name', () => {
    const dup = [...CATEGORIES, { ...CATEGORIES[0]! }];
    const result = validateCategories(dup);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('duplicate code')));
    assert.ok(result.errors.some((error) => error.includes('expected 104 categories')));
  });

  it('refuses a category under a group that does not exist', () => {
    const broken = [{ ...CATEGORIES[0]!, parent: 'not-a-group' }, ...CATEGORIES.slice(1)];
    const result = validateCategories(broken);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('unknown parent')));
  });

  it('refuses an unregistered source and a non-wikipedia page', () => {
    const bad = [
      { ...CATEGORIES[0]!, sourceKey: 'somewhere-else' as 'wikipedia-en' },
      { ...CATEGORIES[1]!, sourceUrl: 'https://example.com/part' },
      ...CATEGORIES.slice(2),
    ];
    const result = validateCategories(bad);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('unregistered source')));
    assert.ok(result.errors.some((error) => error.includes('English Wikipedia')));
  });

  it('gives every group at least one category', () => {
    for (const parent of PARENTS) {
      assert.ok(
        CATEGORIES.some((row) => row.parent === parent.code),
        parent.code,
      );
    }
  });
});
