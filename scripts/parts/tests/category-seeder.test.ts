import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CATEGORIES, PARENTS } from '../categories.js';
import { EXPECTED_CATEGORIES, validateCategories } from '../category-seeder.js';

describe('the 100 part categories', () => {
  it('passes every rule as committed', () => {
    const result = validateCategories(CATEGORIES);
    assert.deepEqual(result.errors, []);
    assert.equal(result.ok, true);
    assert.equal(CATEGORIES.length, EXPECTED_CATEGORIES);
  });

  it('names an English and an Arabic article for every row', () => {
    for (const row of CATEGORIES) {
      assert.match(row.sourceUrl, /^https:\/\/en\.wikipedia\.org\/wiki\/\S+$/, row.code);
      assert.match(row.sourceUrlAr, /^https:\/\/ar\.wikipedia\.org\/wiki\/\S+$/, row.code);
    }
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
    assert.ok(result.errors.some((error) => error.includes('expected 100 categories')));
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
