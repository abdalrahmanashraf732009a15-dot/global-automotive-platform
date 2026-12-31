/**
 * CLI for batch-image-manifest.ts: read one manifest JSON file and print the verdict.
 *
 *   pnpm --filter @gap/db exec tsx ../../scripts/images/validate-batch-image-manifest.ts <manifest.json>
 *
 * Read-only by construction: no network, no download, no database, no file write.
 * Exit 0 means the manifest is complete enough for human licence/identity review;
 * it does not attach a picture, verify a licence, assign a market or publish a row.
 */
import { readFileSync } from 'node:fs';

import { validateBatchImageManifest } from './batch-image-manifest.js';

const path = process.argv[2];
if (!path || process.argv.length !== 3) {
  console.error('usage: validate-batch-image-manifest.ts <manifest.json>');
  process.exit(2);
}

let manifest: unknown;
try {
  manifest = JSON.parse(readFileSync(path, 'utf8'));
} catch (error) {
  console.error(`cannot read manifest JSON: ${error instanceof Error ? error.message : error}`);
  process.exit(2);
}

const verdict = validateBatchImageManifest(manifest);
console.log(JSON.stringify(verdict, null, 2));
process.exit(verdict.ok ? 0 : 1);
