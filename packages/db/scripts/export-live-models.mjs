#!/usr/bin/env node
/**
 * Internal export of the live catalogue models (the "595 export").
 *
 * Usage (internal only, by whoever holds the live database):
 *   DATABASE_URL=... node packages/db/scripts/export-live-models.mjs \
 *     --out data/internal/live-models.json
 *
 * Read-only: a READ ONLY transaction, baseline columns only, no write to
 * the database, and the connection string is never printed or written into
 * the export. The output is the matching input for the 2000 candidate pool
 * (brand/model/slug/body/configurations/aliases), not a publication file.
 * Refuses to overwrite an existing export without --force, so a previous
 * matching input is never silently replaced.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import pg from 'pg';
import { readLiveModelsExport } from './lib/live-models-export.mjs';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const out = outIndex === -1 ? null : args[outIndex + 1];
const force = args.includes('--force');

if (!out) {
  console.error('usage: export-live-models.mjs --out <path> [--force]');
  process.exit(2);
}
if (!process.env.DATABASE_URL) {
  console.error(
    'DATABASE_URL is not set: this internal export reads the live database ' +
      'and there is nothing in the repository to export the 595 from',
  );
  process.exit(2);
}
if (existsSync(out) && !force) {
  console.error(`${out} already exists; pass --force to replace it`);
  process.exit(2);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const document = await readLiveModelsExport(client, new Date().toISOString());
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  const { brands, models, configurations, aliases } = document.counts;
  console.log(
    `live models export: ${models} model(s), ${brands} brand(s), ` +
      `${configurations} configuration(s), ` +
      `${aliases === null ? 'aliases table absent' : `${aliases} alias(es)`} -> ${out}`,
  );
} finally {
  await client.end();
}
