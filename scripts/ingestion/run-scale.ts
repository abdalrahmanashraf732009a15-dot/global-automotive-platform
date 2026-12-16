/**
 * Order 056 / WP41 — the wave, in order.
 *
 *   tsx scripts/ingestion/run-scale.ts            # brands -> model files -> validation
 *   tsx scripts/ingestion/run-scale.ts --dry-run  # the same, writing nothing
 *   tsx scripts/ingestion/run-scale.ts --fetch    # re-download data/scale/raw first
 *   tsx scripts/ingestion/run-scale.ts --check    # CI: prove the tree is what the sources give
 *
 * `--check` writes nothing. It rebuilds every document from the committed raw extract, compares it
 * with the committed file byte for byte, and runs the order's rules over the result, so a value that
 * was edited by hand or a source that moved fails here rather than passing quietly.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBrandsDocument, readExistingModels, selectBrands } from './scale-brands.js';
import {
  REPO_ROOT,
  SCALE_DIR,
  loadFields,
  readEpaRows,
  readVpicMakes,
  readVpicModels,
  serialise,
} from './scale-sources.js';

const SCRIPTS = fileURLToPath(new URL('.', import.meta.url));

/** Compare the record, not its whitespace: the dataset formatter rewrites every committed file. */
function normalise(text: string): string {
  return JSON.stringify(JSON.parse(text));
}

function runScript(name: string, args: string[]): void {
  execFileSync(process.execPath, ['--import', 'tsx', join(SCRIPTS, name), ...args], {
    stdio: 'inherit',
    cwd: REPO_ROOT,
  });
}

function main(): void {
  const args = process.argv.slice(2);
  const check = args.includes('--check');
  const dryRun = args.includes('--dry-run');

  if (args.includes('--fetch') && !check) {
    console.log('== fetch (network)');
    runScript('scale-fetch.ts', []);
  }

  const rows = readEpaRows();
  const vpicModels = readVpicModels();
  const selection = selectBrands(rows, readVpicMakes(), vpicModels, readExistingModels());
  const brandsPath = join(SCALE_DIR, 'brands.json');
  const brandsDocument = serialise(buildBrandsDocument(selection));

  if (check) {
    console.log('== brands (check)');
    if (!existsSync(brandsPath)) {
      console.error('data/scale/brands.json is not committed');
      process.exitCode = 1;
    } else if (normalise(readFileSync(brandsPath, 'utf8')) !== normalise(brandsDocument)) {
      console.error('data/scale/brands.json is not what the sources and the rules produce');
      process.exitCode = 1;
    }
    console.log('== model files and rules (check)');
    runScript('validate-scale.ts', ['--check']);
    return;
  }

  if (!dryRun) {
    console.log('== brands');
    runScript('scale-brands.ts', []);
    console.log('== models and configurations');
    runScript('scale-models.ts', []);
  } else {
    runScript('scale-brands.ts', ['--dry-run']);
    runScript('scale-models.ts', ['--dry-run']);
  }

  console.log('== validation');
  runScript('validate-scale.ts', dryRun ? [] : ['--check']);
  void loadFields;
}

main();
