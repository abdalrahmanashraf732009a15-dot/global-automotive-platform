import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { inventoryForWrite, shouldWriteInventory } from '../audit-inventory-write';

describe('image licence audit inventory writing', () => {
  test('an audit is read-only unless --write is explicit', () => {
    assert.equal(shouldWriteInventory([]), false);
    assert.equal(shouldWriteInventory(['--json']), false);
    assert.equal(shouldWriteInventory(['--write']), true);
  });

  test('a repository-only write preserves committed database evidence', () => {
    const fresh = {
      generated_at: 'new',
      database: { available: false, reason: 'DATABASE_URL is not set', assets: 0, rows: [] },
      repository: { records: 2 },
    };
    const existing = {
      generated_at: 'old',
      database: { available: true, reason: null, assets: 16, rows: [{ id: 'kept' }] },
      repository: { records: 1 },
    };
    assert.deepEqual(inventoryForWrite(fresh, existing), {
      generated_at: 'new',
      database: {
        available: true,
        reason: null,
        assets: 16,
        rows: [{ id: 'kept' }],
        preserved: true,
        preserved_reason: 'DATABASE_URL is not set',
      },
      repository: { records: 2 },
    });
  });

  test('a fresh database reading replaces the committed section', () => {
    const fresh = { database: { available: true, assets: 17 } };
    const existing = { database: { available: true, assets: 16 } };
    assert.equal(inventoryForWrite(fresh, existing), fresh);
  });
});
