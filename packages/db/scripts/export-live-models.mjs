#!/usr/bin/env node
/**
 * Internal export of the live catalogue models (the "595 export").
 *
 * Usage (internal only, by whoever holds the live database):
 *   DATABASE_URL=... node packages/db/scripts/export-live-models.mjs \
 *     --out data/internal/live-models.json --source-label live-catalogue --expect-models 595 --expect-brands 61 --expect-configurations 3063
 *
 * Read-only: a READ ONLY transaction, baseline columns only, no write to
 * the database, and the connection string is never printed or written into
 * the export. The output is the matching input for the 2000 candidate pool
 * (brand/model/slug/body/years/configurations/aliases), not a publication file.
 * Refuses to overwrite an existing export without --force, so a previous
 * matching input is never silently replaced.
 */
import { existsSync, linkSync, mkdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import pg from 'pg';
import {
  parseLiveModelsExportArgs,
  readLiveModelsExport,
  validateLiveModelsExport,
} from './lib/live-models-export.mjs';

let parsed;
try {
  parsed = parseLiveModelsExportArgs(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  console.error(
    'usage: export-live-models.mjs --out <path> --source-label <non-secret-name> ' +
      '--expect-models N --expect-brands N --expect-configurations N ' +
      '[--environment NAME] [--commit SHA] [--force]',
  );
  process.exit(2);
}
const { out, force, expected } = parsed;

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
  const document = validateLiveModelsExport(
    await readLiveModelsExport(client, new Date().toISOString(), parsed),
    expected,
  );
  mkdirSync(dirname(out), { recursive: true });
  const temporary = join(dirname(out), `.${basename(out)}.${process.pid}.tmp`);
  writeFileSync(temporary, `${JSON.stringify(document, null, 2)}\n`, {
    encoding: 'utf8',
    mode: 0o600,
    flag: 'wx',
  });
  try {
    if (force) renameSync(temporary, out);
    else {
      linkSync(temporary, out);
      unlinkSync(temporary);
    }
  } catch (error) {
    try {
      unlinkSync(temporary);
    } catch {}
    throw error;
  }
  const { brands, models, configurations, modelYears } = document.counts;
  console.log(
    `live models export: ${models} model(s), ${brands} brand(s), ` +
      `${configurations} configuration(s), ${modelYears} distinct model year(s); ` +
      `${document.aliasesReport} -> ${out}`,
  );
} finally {
  await client.end();
}
