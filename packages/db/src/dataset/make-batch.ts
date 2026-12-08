/**
 * Write the manifest for a batch of catalogue data.
 *
 *   pnpm db:make-batch -- --id batch-2026-12-07 --description "the curated dataset as imported"
 *
 * It reads every file under data/vehicles (or the files given with --file), takes each
 * file's sha256, its make/model/market, the source urls it cites, the date it was retrieved
 * and how many rows it holds, and writes data/batches/<id>.json. That manifest is committed
 * with the data it describes, so the diff of a new batch is the diff of the cars added.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { BatchFile, BatchManifest } from './batch.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const dataDir = process.env.GAP_DATA_DIR ?? join(repoRoot, 'data');

type Args = { id: string; description: string; files: string[] };

function parseArgs(argv: string[]): Args {
  const args: Args = { id: '', description: '', files: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--id') args.id = argv[++i] ?? '';
    else if (a === '--description') args.description = argv[++i] ?? '';
    else if (a === '--file') args.files.push(resolve(argv[++i] ?? ''));
  }
  return args;
}

function datasetFiles(): string[] {
  const vehicles = join(dataDir, 'vehicles');
  const out: string[] = [];
  for (const make of readdirSync(vehicles)
    .filter((m) => statSync(join(vehicles, m)).isDirectory())
    .sort()) {
    for (const f of readdirSync(join(vehicles, make))
      .filter((f) => f.endsWith('.json'))
      .sort()) {
      out.push(join(vehicles, make, f));
    }
  }
  return out;
}

type FileShape = {
  make?: string;
  model?: string;
  market?: string;
  sources?: { url?: string; retrieved_at?: string }[];
  variants?: unknown[];
};

function entry(path: string): BatchFile {
  const text = readFileSync(path, 'utf8');
  const parsed = JSON.parse(text) as FileShape;
  const sources = (parsed.sources ?? []).map((s) => s?.url).filter((u): u is string => !!u);
  return {
    path: relative(repoRoot, path),
    sha256: createHash('sha256').update(text).digest('hex'),
    make: String(parsed.make ?? ''),
    model: String(parsed.model ?? ''),
    market: String(parsed.market ?? ''),
    retrievedAt: (parsed.sources ?? [])[0]?.retrieved_at ?? null,
    sources,
    rows: Array.isArray(parsed.variants) ? parsed.variants.length : 0,
  };
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  if (!args.id) throw new Error('--id is required, e.g. --id batch-2026-12-07');
  const files = args.files.length ? args.files : datasetFiles();
  const manifest: BatchManifest = {
    id: args.id,
    description: args.description || `catalogue batch ${args.id}`,
    createdAt: new Date().toISOString().slice(0, 10),
    files: files.map(entry),
  };
  const dir = join(dataDir, 'batches');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const target = join(dir, `${args.id}.json`);
  writeFileSync(target, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const rows = manifest.files.reduce((n, f) => n + f.rows, 0);
  const dates = manifest.files
    .map((f) => f.retrievedAt)
    .filter((d): d is string => !!d)
    .sort();
  console.log(
    JSON.stringify(
      {
        manifest: relative(repoRoot, target),
        id: manifest.id,
        files: manifest.files.length,
        rows,
        firstRetrievedAt: dates[0] ?? null,
        lastRetrievedAt: dates[dates.length - 1] ?? null,
      },
      null,
      2,
    ),
  );
}

main();
