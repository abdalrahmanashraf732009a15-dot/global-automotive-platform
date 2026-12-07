import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/**
 * How much of the dataset schema each model actually carries, read from the committed
 * dataset rather than guessed from the database.
 *
 * Every model file writes `unavailable` as exactly the schema fields it does not have
 * (tools/dataset/common.py), so filled + unavailable is the schema size for that file.
 * That keeps the number honest when the schema grows: nothing here hardcodes 34.
 */
export type Completeness = { filled: number; total: number };

/** Explicit dataset root, found once and cached.
 *
 *  The web build runs from `apps/web` and the dataset tooling runs from the repository root, so a
 *  single relative path is wrong for one of them. The old `process.cwd()/../../data` silently
 *  produced an empty map whenever the working directory was not `apps/web`, and the completeness
 *  badge then rendered for nobody. Walk up from the working directory until a directory holds both
 *  `data/vehicles` and `data/schema/fields.json`, and fail with the paths that were tried when
 *  nothing matches. `GAP_DATA_DIR` overrides the search and must point at the data directory. */
export function findDataDir(
  cwd: string = process.cwd(),
  override: string | undefined = process.env.GAP_DATA_DIR,
): string {
  const isDataset = (dir: string): boolean =>
    existsSync(join(dir, 'vehicles')) && existsSync(join(dir, 'schema', 'fields.json'));

  if (override) {
    const dir = resolve(override);
    if (isDataset(dir)) return dir;
    throw new Error(
      `GAP_DATA_DIR=${dir} is not a dataset directory (needs vehicles/ and schema/fields.json)`,
    );
  }

  const tried: string[] = [];
  let dir = resolve(cwd);
  for (let depth = 0; depth < 5; depth += 1) {
    tried.push(dir);
    const candidate = join(dir, 'data');
    if (isDataset(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new Error(
    `dataset root not found: no data/vehicles plus data/schema/fields.json in ${tried.join(', ')}. ` +
      'Set GAP_DATA_DIR to the repository data directory.',
  );
}

let cached: { dataDir: string; datasetDir: string } | null = null;

function roots(): { dataDir: string; datasetDir: string } {
  if (!cached) {
    const dataDir = findDataDir();
    cached = { dataDir, datasetDir: join(dataDir, 'vehicles') };
  }
  return cached;
}

/** The schema size comes from data/schema/fields.json, written by tools/dataset/export.py.
 *  Deriving it per file (filled + unavailable) understates it: some files were written
 *  before a field existed, so they list 32 or 33 while the schema has 34. */
function schemaSize(): number {
  const { dataDir } = roots();
  const path = join(dataDir, 'schema', 'fields.json');
  let schema: { fields?: string[] };
  try {
    schema = JSON.parse(readFileSync(path, 'utf8')) as { fields?: string[] };
  } catch (error) {
    throw new Error(`cannot read the dataset schema at ${path}: ${(error as Error).message}`);
  }
  const size = schema.fields?.length ?? 0;
  if (size === 0) throw new Error(`the dataset schema at ${path} lists no fields`);
  return size;
}

export function completenessByModel(): Record<string, Completeness> {
  const out: Record<string, Completeness> = {};
  const total = schemaSize();
  const { datasetDir } = roots();
  let makes: string[];
  try {
    makes = readdirSync(datasetDir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
  } catch (error) {
    throw new Error(`cannot list the dataset at ${datasetDir}: ${(error as Error).message}`);
  }
  for (const make of makes) {
    let files: string[] = [];
    try {
      files = readdirSync(join(datasetDir, make)).filter((f) => f.endsWith('.json'));
    } catch {
      continue;
    }
    for (const file of files) {
      try {
        const model = JSON.parse(readFileSync(join(datasetDir, make, file), 'utf8')) as {
          make?: string;
          model?: string;
          variants?: { fields?: Record<string, unknown>; unavailable?: string[] }[];
        };
        const variant = model.variants?.[0];
        if (!variant) continue;
        const filled = Object.keys(variant.fields ?? {}).length;
        if (total > 0) {
          out[`${(model.make ?? make).toLowerCase()}|${(model.model ?? '').toLowerCase()}`] = {
            filled,
            total,
          };
        }
      } catch {
        continue;
      }
    }
  }
  return out;
}
