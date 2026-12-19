import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { seedCenters } from '../seeder.js';
import { ensureCenterSource } from '../source-registry.js';
import type { DbClient } from '../../parts/provenance.js';

function fake(responses: unknown[][]) {
  const calls: { sql: string; values?: unknown[] }[] = [];
  const client: DbClient = {
    async connect() {},
    async end() {},
    async query<T>(sql: string, values?: unknown[]) {
      calls.push({ sql, values });
      return { rows: (responses.shift() ?? []) as T[] };
    },
  };
  return { client, calls };
}

describe('service-center source registration', () => {
  it('registers a new source with the actual retrieval date and no reuse grant', async () => {
    const { client, calls } = fake([[], [{ id: 'licence' }], [{ id: 'source' }]]);
    assert.equal(await ensureCenterSource(client, 'ford-eg-branches', '2026-12-18'), 'source');
    assert.match(calls[1]!.sql, /false, false, true, \$3, false/);
    assert.equal(calls[2]!.values?.[3], '2026-12-18');
  });

  it('reuses an existing registered URL without writing a duplicate licence', async () => {
    const { client, calls } = fake([[{ id: 'existing' }]]);
    assert.equal(await ensureCenterSource(client, 'ford-eg-branches', '2026-12-18'), 'existing');
    assert.equal(calls.length, 1);
  });

  it('does not write rows if an excluded inherited row already exists', async () => {
    const key = 'Kia Service Center - Abu Rawash';
    const calls: string[] = [];
    const client: DbClient = {
      async connect() {},
      async end() {},
      async query<T>(sql: string) {
        calls.push(sql);
        return {
          rows: (sql.startsWith('SELECT name FROM service_centers') ? [{ name: key }] : []) as T[],
        };
      },
    };
    await assert.rejects(seedCenters(client), /Existing rows need reviewer disposition/);
    assert.ok(calls.includes('ROLLBACK'));
    assert.ok(calls.every((sql) => !/INSERT|UPDATE|DELETE|COMMIT/.test(sql)));
  });
});
