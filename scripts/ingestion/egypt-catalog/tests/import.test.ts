/**
 * The importer, against a seeded database.
 *
 * This is the test that would have caught the defect WP43 found by hand: the seed writes the
 * four makes it knows under their full corporate names with the short slug
 * (`Toyota Motor Corporation` / `toyota`), and a name-only lookup in the importer missed them,
 * so the insert died on `manufacturers_slug_key` and the catalogue could not be imported into
 * any database that had been seeded.
 *
 * It runs only where there is a database: `DATABASE_URL` set and the migrations and seed already
 * applied, which is what Data CI does before it. Without a database it skips, because a skip is
 * honest and a green run against nothing is not.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', '..', '..');
const IMPORTER = join(ROOT, 'packages', 'db', 'scripts', 'import-egypt-catalogue.mjs');
const DATA = join(ROOT, 'data', 'egypt');
const DATABASE_URL = process.env.DATABASE_URL;
const require = createRequire(join(ROOT, 'packages', 'db', 'package.json'));
const { Client } = require('pg') as {
  Client: new (config: { connectionString: string }) => {
    connect(): Promise<void>;
    query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
    end(): Promise<void>;
  };
};

/** The four makes the seed already holds, with the name it holds them under. */
const SEEDED = [
  { slug: 'toyota', name: 'Toyota Motor Corporation' },
  { slug: 'honda', name: 'Honda Motor Co., Ltd.' },
  { slug: 'mazda', name: 'Mazda Motor Corporation' },
  { slug: 'ford', name: 'Ford Motor Company' },
];

function runImporter(asJson = false): string {
  return execFileSync(process.execPath, [IMPORTER, ...(asJson ? ['--json'] : [])], {
    cwd: ROOT,
    env: { ...process.env, DATABASE_URL },
    encoding: 'utf8',
  });
}

describe(
  'import-egypt-catalogue against a seeded database',
  { skip: !DATABASE_URL && 'DATABASE_URL is not set' },
  () => {
    it('imports, reuses the seeded manufacturers, and a second run inserts nothing', async () => {
      const first = JSON.parse(runImporter(true));
      assert.equal(first.models_in_files, 301, 'the catalogue the import reads');
      assert.equal(first.models_without_source, 0, 'no imported model is left without a source');
      assert.equal(first.verified_levels.unverified, 301, 'every imported model is unverified');
      assert.equal(first.verified_levels.other ?? 0, 0, 'nothing is imported above unverified');

      const second = JSON.parse(runImporter(true));
      assert.equal(second.inserted.models, 0, 'a second run inserts no model');
      assert.equal(second.inserted.brands, 0, 'a second run inserts no brand');
      assert.equal(second.inserted.manufacturers, 0, 'a second run inserts no manufacturer');
      assert.equal(second.inserted.data_sources, 0, 'a second run inserts no source');

      const client = new Client({ connectionString: DATABASE_URL! });
      await client.connect();
      try {
        // The defect: one slug, one row. A collision here is the import having died.
        const duplicates = await client.query(
          `SELECT slug, count(*) AS n FROM manufacturers GROUP BY slug HAVING count(*) > 1`,
        );
        assert.deepEqual(duplicates.rows, [], 'no manufacturer slug is used twice');

        for (const make of SEEDED) {
          const rows = await client.query(`SELECT name FROM manufacturers WHERE slug = $1`, [
            make.slug,
          ]);
          assert.equal(rows.rows.length, 1, `${make.slug} resolves to exactly one manufacturer`);
          assert.equal(
            rows.rows[0].name,
            make.name,
            `${make.slug} keeps the name the seed gave it rather than being renamed`,
          );
        }

        /* The rows this import wrote, not every row those brands have: the seed's own five cars
           carry their provenance in `audit_logs` and have no `vehicle_models.source_id`, which is
           another package's shape and not something this test should call a failure. */
        const slugs = SEEDED.filter((make) =>
          existsSync(join(DATA, 'models', `${make.slug}.json`)),
        ).flatMap((make) =>
          (
            JSON.parse(readFileSync(join(DATA, 'models', `${make.slug}.json`), 'utf8')) as {
              models: { slug: string }[];
            }
          ).models.map((m) => m.slug),
        );
        assert.ok(slugs.length > 0, 'the catalogue has rows for the seeded makes');
        const models = await client.query(
          `SELECT count(*)::int AS n,
                  count(*) FILTER (WHERE source_id IS NULL)::int AS without_source,
                  count(*) FILTER (WHERE verification_status <> 'unverified')::int AS not_unverified
             FROM vehicle_models
            WHERE slug = ANY($1::text[])`,
          [slugs],
        );
        assert.equal(
          Number(models.rows[0].n),
          slugs.length,
          'every catalogue row for those makes landed',
        );
        assert.equal(models.rows[0].without_source, 0, 'every imported model row names its source');
        assert.equal(
          models.rows[0].not_unverified,
          0,
          'no imported row claims a level above unverified',
        );
      } finally {
        await client.end();
      }
    });
  },
);
