import assert from 'node:assert/strict';
import { test } from 'node:test';

import { importParts } from '../parts-importer.js';
import type { DbClient } from '../provenance.js';

/**
 * A database that answers the importer's reads and records every write it is
 * asked to make. Nothing here connects anywhere: the point is what the importer
 * does not send, not what a real database would do with it.
 */
function fakeDb() {
  const writes: string[] = [];
  const client = {
    async query(sql: string) {
      const text = sql.trim();
      if (/^(SELECT|BEGIN|COMMIT|ROLLBACK)/i.test(text)) return { rows: [] } as never;
      writes.push(text.split('\n')[0]!.slice(0, 60));
      return { rows: [] } as never;
    },
  };
  return { client: client as unknown as DbClient, writes };
}

const part = (over: Record<string, string> = {}) => ({
  sku: 'FIX-1',
  mpn: '123456',
  name: 'ATE brake shoe set 03.0137-0150.2',
  brand: 'ATE',
  category: 'brake-shoe',
  description: 'A shoe set.',
  sourceKey: 'ngk-catalogue-2026',
  sourceUrl: 'https://example.invalid/parts#page=1',
  fetchedAt: '2026-12-16',
  ...over,
});

test('a name that contradicts its category is refused before the first write', async () => {
  const db = fakeDb();
  const result = await importParts(db.client, [part({ category: 'brake-drum' })]);
  assert.equal(result.written, 0);
  assert.match(result.refused[0]?.reason ?? '', /brake shoe/);
  assert.deepEqual(db.writes, []);
});

test('an unregistered source is refused before the first write', async () => {
  const db = fakeDb();
  const result = await importParts(db.client, [part({ sourceKey: 'a-source-nobody-registered' })]);
  assert.equal(result.written, 0);
  assert.match(result.refused[0]?.reason ?? '', /unregistered source/);
  assert.deepEqual(db.writes, []);
});
