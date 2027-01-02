/**
 * Owner image batch import — preparation and validation, dry-run by default.
 *
 * The owner's car pictures arrive as numbered batches of 2048x1152 WebP,
 * eight angles per generation, laid out as:
 *
 *   Rookie/batch-NN/<file>.webp
 *
 * with a CSV manifest naming every file and the generation it belongs to:
 *
 *   path,brand_slug,model_slug,generation_code,market_code,model_year,angle
 *   Rookie/batch-01/0001.webp,mazda,3,BP,EG,2024,front-three-quarter
 *
 * Angles (the eight): front, front-three-quarter, side, rear-three-quarter,
 * rear, interior-dashboard, interior-seats, detail.
 *
 * This script validates and reports; it guesses nothing:
 *   - every CSV path must match Rookie/batch-NN/...webp and exist under --root;
 *   - the file must really be WebP (RIFF header) at the expected dimensions
 *     (--expect 2048x1152 by default, or --expect any);
 *   - duplicate paths, duplicate (generation, angle) pairs and duplicate
 *     file contents (sha256) are errors;
 *   - .webp files under Rookie/batch-* that no CSV row names are orphans;
 *   - a row matches a generation only by exact brand_slug + model_slug +
 *     generation_code, and a production year only by exact market_code +
 *     model_year inside that generation. Zero or several candidates go to
 *     the unmatched report — never a nearest match.
 *
 * Generation index sources (read-only): --index <csv> with columns
 * brand_slug,model_slug,generation_code,generation_id,production_year_id,
 * market_code,model_year,start_year,end_year — or DATABASE_URL, read with a
 * plain SELECT. With neither, every row is reported unmatched (no index).
 *
 * Writing is behind an explicit flag and is off by default:
 *
 *   --write-db   (requires DATABASE_URL; refuses if the report has any
 *                 error or unmatched row, so a batch lands whole or not
 *                 at all)
 *
 * The write is idempotent: media_assets upserts on its unique storage_key,
 * and vehicle_images inserts only when no row already links that
 * production year + asset + angle. Rows land as draft / not_displayed with
 * no licence row: the owner_generated licence/display policy is the
 * reviewer's decision and this script does not change it.
 *
 * Usage:
 *   tsx scripts/images/import-owner-images.ts --csv manifest.csv --root . \
 *       [--index generations.csv] [--expect 2048x1152|any] \
 *       [--report report.json] [--write-db]
 *
 * Exit code 0 only when the report is clean (no errors, no unmatched,
 * no orphans); the JSON report is printed either way.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

export const OWNER_ANGLES = [
  'front',
  'front-three-quarter',
  'side',
  'rear-three-quarter',
  'rear',
  'interior-dashboard',
  'interior-seats',
  'detail',
] as const;
export type OwnerAngle = (typeof OWNER_ANGLES)[number];

export function viewTypeForAngle(angle: string): 'exterior' | 'interior' | 'detail' {
  if (angle.startsWith('interior-')) return 'interior';
  if (angle === 'detail') return 'detail';
  return 'exterior';
}

export interface ManifestRow {
  line: number;
  path: string;
  brandSlug: string;
  modelSlug: string;
  generationCode: string;
  marketCode: string;
  modelYear: number | null;
  angle: string;
}

export interface GenerationIndexEntry {
  brandSlug: string;
  modelSlug: string;
  generationCode: string;
  generationId: string;
  productionYearId: string;
  marketCode: string;
  modelYear: number;
  startYear: number | null;
  endYear: number | null;
}

export interface FileFacts {
  exists: boolean;
  width: number | null;
  height: number | null;
  byteSize: number;
  sha256: string | null;
}

export interface RowVerdict {
  line: number;
  path: string;
  angle: string;
  generationKey: string;
  errors: string[];
  matched: {
    generationId: string;
    productionYearId: string;
  } | null;
  unmatchedReason: string | null;
  width: number | null;
  height: number | null;
  sha256: string | null;
  byteSize: number;
}

export interface ImportReport {
  dryRun: boolean;
  rows: number;
  matched: number;
  errors: { line: number; path: string; error: string }[];
  unmatched: { line: number; path: string; reason: string }[];
  orphans: string[];
  /** Angles still missing per generation key (1-3 angles is allowed). */
  missingAngles: Record<string, string[]>;
  verdicts: RowVerdict[];
}

const BATCH_PATH = /^Rookie\/batch-\d{2,}\/[^/].*\.webp$/i;

/** Minimal CSV: quoted fields, embedded commas/quotes, CRLF. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  row.push(field);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim());
  return rows
    .slice(1)
    .map((cells) => Object.fromEntries(header.map((h, i) => [h, (cells[i] ?? '').trim()])));
}

export function manifestRows(csvText: string): ManifestRow[] {
  return parseCsv(csvText).map((r, i) => ({
    line: i + 2,
    path: (r.path ?? '').replace(/^\.\//, ''),
    brandSlug: r.brand_slug ?? '',
    modelSlug: r.model_slug ?? '',
    generationCode: r.generation_code ?? '',
    marketCode: r.market_code ?? '',
    modelYear: /^\d{4}$/.test(r.model_year ?? '') ? Number(r.model_year) : null,
    angle: r.angle ?? '',
  }));
}

export function indexRows(csvText: string): GenerationIndexEntry[] {
  return parseCsv(csvText).map((r) => ({
    brandSlug: r.brand_slug ?? '',
    modelSlug: r.model_slug ?? '',
    generationCode: r.generation_code ?? '',
    generationId: r.generation_id ?? '',
    productionYearId: r.production_year_id ?? '',
    marketCode: r.market_code ?? '',
    modelYear: Number(r.model_year),
    startYear: r.start_year ? Number(r.start_year) : null,
    endYear: r.end_year ? Number(r.end_year) : null,
  }));
}

/** WebP dimensions from the RIFF header (VP8X / VP8L / lossy VP8). */
export function webpDimensions(buf: Buffer): { width: number; height: number } | null {
  if (
    buf.length < 30 ||
    buf.toString('ascii', 0, 4) !== 'RIFF' ||
    buf.toString('ascii', 8, 12) !== 'WEBP'
  ) {
    return null;
  }
  const chunk = buf.toString('ascii', 12, 16);
  if (chunk === 'VP8X') {
    return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  }
  if (chunk === 'VP8L') {
    if (buf[20] !== 0x2f) return null;
    const bits = buf.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
  }
  if (chunk === 'VP8 ') {
    if (buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) return null;
    return {
      width: buf.readUInt16LE(26) & 0x3fff,
      height: buf.readUInt16LE(28) & 0x3fff,
    };
  }
  return null;
}

export function fileFacts(root: string, relPath: string): FileFacts {
  const full = join(root, relPath);
  if (!existsSync(full)) {
    return { exists: false, width: null, height: null, byteSize: 0, sha256: null };
  }
  const buf = readFileSync(full);
  const dims = webpDimensions(buf);
  return {
    exists: true,
    width: dims?.width ?? null,
    height: dims?.height ?? null,
    byteSize: buf.length,
    sha256: createHash('sha256').update(buf).digest('hex'),
  };
}

/** Every .webp under the Rookie batch folders (recursive), manifest-style. */
export function listBatchFiles(root: string): string[] {
  const base = join(root, 'Rookie');
  if (!existsSync(base)) return [];
  const out: string[] = [];
  const walk = (dir: string, rel: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const childRel = `${rel}/${entry.name}`;
      if (entry.isDirectory()) walk(join(dir, entry.name), childRel);
      else if (/\.webp$/i.test(entry.name)) out.push(childRel);
    }
  };
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    if (entry.isDirectory() && /^batch-\d{2,}$/i.test(entry.name)) {
      walk(join(base, entry.name), `Rookie/${entry.name}`);
    }
  }
  return out.sort();
}

export interface ValidateOptions {
  expect: { width: number; height: number } | null;
  facts: (relPath: string) => FileFacts;
  batchFiles: string[];
  index: GenerationIndexEntry[] | null;
}

export function validateManifest(rows: ManifestRow[], opts: ValidateOptions): ImportReport {
  const verdicts: RowVerdict[] = [];
  const seenPaths = new Map<string, number>();
  const seenGenAngle = new Map<string, number>();
  const seenHashes = new Map<string, string>();
  const anglesByGeneration = new Map<string, Set<string>>();

  for (const row of rows) {
    const errors: string[] = [];
    const generationKey = `${row.brandSlug}/${row.modelSlug}/${row.generationCode}`;
    if (!BATCH_PATH.test(row.path) || row.path.includes('..')) {
      errors.push(`path must match Rookie/batch-NN/...webp: ${row.path || '(empty)'}`);
    }
    if (!row.brandSlug || !row.modelSlug || !row.generationCode) {
      errors.push('brand_slug, model_slug and generation_code are required');
    }
    if (!(OWNER_ANGLES as readonly string[]).includes(row.angle)) {
      errors.push(`angle must be one of ${OWNER_ANGLES.join(', ')}: ${row.angle || '(empty)'}`);
    }
    if (!row.marketCode || row.modelYear === null) {
      errors.push('market_code and a 4-digit model_year are required');
    }
    const firstPath = seenPaths.get(row.path);
    if (firstPath !== undefined) errors.push(`duplicate path (first on line ${firstPath})`);
    else seenPaths.set(row.path, row.line);
    const genAngle = `${generationKey}|${row.angle}`;
    const firstGenAngle = seenGenAngle.get(genAngle);
    if (firstGenAngle !== undefined) {
      errors.push(`duplicate angle for generation (first on line ${firstGenAngle})`);
    } else seenGenAngle.set(genAngle, row.line);
    if ((OWNER_ANGLES as readonly string[]).includes(row.angle)) {
      const set = anglesByGeneration.get(generationKey) ?? new Set<string>();
      set.add(row.angle);
      anglesByGeneration.set(generationKey, set);
    }

    const facts = BATCH_PATH.test(row.path)
      ? opts.facts(row.path)
      : { exists: false, width: null, height: null, byteSize: 0, sha256: null };
    if (BATCH_PATH.test(row.path) && !facts.exists) errors.push('file does not exist under --root');
    if (facts.exists && (facts.width === null || facts.height === null)) {
      errors.push('file is not a readable WebP (RIFF/VP8 header)');
    }
    if (
      facts.exists &&
      opts.expect &&
      facts.width !== null &&
      (facts.width !== opts.expect.width || facts.height !== opts.expect.height)
    ) {
      errors.push(
        `dimensions ${facts.width}x${facts.height}, expected ${opts.expect.width}x${opts.expect.height}`,
      );
    }
    if (facts.sha256) {
      const firstHash = seenHashes.get(facts.sha256);
      if (firstHash && firstHash !== row.path) {
        errors.push(`duplicate file content (same sha256 as ${firstHash})`);
      } else seenHashes.set(facts.sha256, row.path);
    }

    /* Exact generation + production-year match, or unmatched. No guessing. */
    let matched: RowVerdict['matched'] = null;
    let unmatchedReason: string | null = null;
    if (!opts.index) {
      unmatchedReason = 'no generation index (--index or DATABASE_URL not provided)';
    } else {
      const generations = opts.index.filter(
        (e) =>
          e.brandSlug === row.brandSlug &&
          e.modelSlug === row.modelSlug &&
          e.generationCode === row.generationCode,
      );
      const generationIds = new Set(generations.map((e) => e.generationId));
      if (generationIds.size === 0) {
        unmatchedReason = `no generation ${generationKey} in index`;
      } else if (generationIds.size > 1) {
        unmatchedReason = `ambiguous generation ${generationKey}: ${generationIds.size} ids in index`;
      } else {
        const years = generations.filter(
          (e) => e.marketCode === row.marketCode && e.modelYear === row.modelYear,
        );
        const yearIds = new Set(years.map((e) => e.productionYearId));
        if (yearIds.size === 0) {
          unmatchedReason = `generation ${generationKey} has no production year ${row.marketCode}/${row.modelYear}`;
        } else if (yearIds.size > 1) {
          unmatchedReason = `ambiguous production year ${row.marketCode}/${row.modelYear} for ${generationKey}`;
        } else {
          matched = {
            generationId: [...generationIds][0],
            productionYearId: [...yearIds][0],
          };
        }
      }
    }

    verdicts.push({
      line: row.line,
      path: row.path,
      angle: row.angle,
      generationKey,
      errors,
      matched,
      unmatchedReason,
      width: facts.width,
      height: facts.height,
      sha256: facts.sha256,
      byteSize: facts.byteSize,
    });
  }

  const named = new Set(rows.map((r) => r.path));
  const orphans = opts.batchFiles.filter((f) => !named.has(f));
  const missingAngles: Record<string, string[]> = {};
  for (const [key, set] of anglesByGeneration) {
    const missing = OWNER_ANGLES.filter((a) => !set.has(a));
    if (missing.length) missingAngles[key] = missing;
  }
  return {
    dryRun: true,
    rows: rows.length,
    matched: verdicts.filter((v) => v.matched && !v.errors.length).length,
    errors: verdicts.flatMap((v) =>
      v.errors.map((error) => ({ line: v.line, path: v.path, error })),
    ),
    unmatched: verdicts
      .filter((v) => v.unmatchedReason)
      .map((v) => ({ line: v.line, path: v.path, reason: v.unmatchedReason as string })),
    orphans,
    missingAngles,
    verdicts,
  };
}

export function reportIsClean(report: ImportReport): boolean {
  return report.errors.length === 0 && report.unmatched.length === 0 && report.orphans.length === 0;
}

/* ---- database (read-only index; idempotent write behind --write-db) ---- */

export interface DbClient {
  connect(): Promise<void>;
  query<T = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: T[] }>;
  end(): Promise<void>;
}

async function connectDb(): Promise<DbClient> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is required for database access');
  const require = createRequire(new URL('../../packages/db/package.json', import.meta.url));
  const pg = require('pg') as {
    Client: new (options: { connectionString: string }) => DbClient;
  };
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  return client;
}

export async function loadIndexFromDb(client: DbClient): Promise<GenerationIndexEntry[]> {
  const { rows } = await client.query<{
    brand_slug: string;
    model_slug: string;
    generation_code: string;
    generation_id: string;
    production_year_id: string;
    market_code: string;
    model_year: number;
    start_year: number | null;
    end_year: number | null;
  }>(
    `SELECT b.slug AS brand_slug, m.slug AS model_slug, g.code AS generation_code,
            g.id AS generation_id, py.id AS production_year_id,
            mk.code AS market_code, py.model_year, g.start_year, g.end_year
       FROM generations g
       JOIN vehicle_models m ON m.id = g.model_id
       JOIN brands b ON b.id = m.brand_id
       JOIN production_years py ON py.generation_id = g.id
       JOIN markets mk ON mk.id = py.market_id`,
  );
  return rows.map((r) => ({
    brandSlug: r.brand_slug,
    modelSlug: r.model_slug,
    generationCode: r.generation_code,
    generationId: r.generation_id,
    productionYearId: r.production_year_id,
    marketCode: r.market_code,
    modelYear: Number(r.model_year),
    startYear: r.start_year === null ? null : Number(r.start_year),
    endYear: r.end_year === null ? null : Number(r.end_year),
  }));
}

/**
 * Idempotent write of a clean report. Draft + not_displayed + no licence:
 * the owner_generated policy stays the reviewer's decision.
 */
export async function writeReportToDb(
  client: DbClient,
  report: ImportReport,
): Promise<{ assets: number; imagesInserted: number; imagesExisting: number }> {
  if (!reportIsClean(report)) {
    throw new Error('refusing to write: report has errors, unmatched rows or orphans');
  }
  let imagesInserted = 0;
  let imagesExisting = 0;
  await client.query('BEGIN');
  try {
    for (const v of report.verdicts) {
      const storageKey = `owner/${v.path}`;
      const asset = await client.query<{ id: string }>(
        `INSERT INTO media_assets
           (storage_key, mime_type, byte_size, width, height, checksum_sha256, status)
         VALUES ($1, 'image/webp', $2, $3, $4, $5, 'draft')
         ON CONFLICT (storage_key) DO UPDATE
           SET byte_size = EXCLUDED.byte_size, width = EXCLUDED.width,
               height = EXCLUDED.height, checksum_sha256 = EXCLUDED.checksum_sha256,
               updated_at = now()
         RETURNING id`,
        [storageKey, v.byteSize, v.width, v.height, v.sha256],
      );
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO vehicle_images
           (production_year_id, media_asset_id, view_type, angle, sort_order, is_primary, status)
         SELECT $1, $2, $3, $4, $5, false, 'draft'
          WHERE NOT EXISTS (
            SELECT 1 FROM vehicle_images
             WHERE production_year_id = $1 AND media_asset_id = $2 AND angle = $4
          )
         RETURNING id`,
        [
          v.matched?.productionYearId,
          asset.rows[0].id,
          viewTypeForAngle(v.angle),
          v.angle,
          OWNER_ANGLES.indexOf(v.angle as OwnerAngle),
        ],
      );
      if (inserted.rows.length) imagesInserted++;
      else imagesExisting++;
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
  return { assets: report.verdicts.length, imagesInserted, imagesExisting };
}

/* ---- CLI ---- */

function argValue(argv: string[], name: string): string | null {
  const at = argv.indexOf(name);
  return at >= 0 ? (argv[at + 1] ?? null) : null;
}

async function main(argv: string[]): Promise<number> {
  const csvPath = argValue(argv, '--csv');
  if (!csvPath) {
    console.error(
      'usage: import-owner-images --csv manifest.csv [--root .] [--index generations.csv] [--expect 2048x1152|any] [--report report.json] [--write-db]',
    );
    return 2;
  }
  const root = argValue(argv, '--root') ?? '.';
  const writeDb = argv.includes('--write-db');
  const expectRaw = argValue(argv, '--expect') ?? '2048x1152';
  const expectMatch = /^(\d+)x(\d+)$/.exec(expectRaw);
  if (expectRaw !== 'any' && !expectMatch) {
    console.error(`--expect must be WxH or any: ${expectRaw}`);
    return 2;
  }
  const expect = expectMatch
    ? { width: Number(expectMatch[1]), height: Number(expectMatch[2]) }
    : null;

  const rows = manifestRows(readFileSync(csvPath, 'utf8'));
  let index: GenerationIndexEntry[] | null = null;
  let client: DbClient | null = null;
  const indexPath = argValue(argv, '--index');
  if (indexPath) {
    index = indexRows(readFileSync(indexPath, 'utf8'));
  } else if (process.env.DATABASE_URL) {
    client = await connectDb();
    index = await loadIndexFromDb(client);
  }

  const report = validateManifest(rows, {
    expect,
    facts: (rel) => fileFacts(root, rel),
    batchFiles: listBatchFiles(root),
    index,
  });
  report.dryRun = !writeDb;

  let writeResult: Awaited<ReturnType<typeof writeReportToDb>> | null = null;
  if (writeDb) {
    if (!reportIsClean(report)) {
      console.error('refusing --write-db: report is not clean (see report)');
    } else {
      client ??= await connectDb();
      writeResult = await writeReportToDb(client, report);
    }
  }
  if (client) await client.end();

  const output = { ...report, writeResult };
  const reportPath = argValue(argv, '--report');
  if (reportPath) writeFileSync(reportPath, `${JSON.stringify(output, null, 2)}\n`);
  console.log(JSON.stringify(output, null, 2));
  return reportIsClean(report) ? 0 : 1;
}

const invokedDirectly =
  process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href;
if (invokedDirectly) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (error) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(2);
    },
  );
}
