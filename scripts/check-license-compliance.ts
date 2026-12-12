// The image and 3D licence gate (ADR-0018, ADR-0019).
//
// Two sources of truth, checked the same way:
//   - the records the repository keeps on disk: docs/licenses/images.json,
//     docs/licenses/3d-models.json, and one licence file per model in
//     docs/licenses/3d/
//   - the rows the API serves from, when DATABASE_URL is set: asset_licenses and
//     the five tables that point at it (media_assets, vehicle_images,
//     vehicle_3d_models, assets_3d, product_images)
//
// A record that breaks the policy fails the run (exit 1). A record that predates
// the policy is reported as legacy debt and does not fail it: a policy cannot
// rewrite history, and order 005 forbids editing an existing licence record. The
// debt is printed in full on every run so it cannot be quietly forgotten, and
// --strict fails on it too, for the day it is cleared.
//
// A file or a table that is not there is skipped with a printed reason, never a
// crash: this has to survive a fresh clone that has not migrated yet.
//
//   node --experimental-strip-types scripts/check-license-compliance.ts
//   node --experimental-strip-types scripts/check-license-compliance.ts --strict
//   node --experimental-strip-types scripts/check-license-compliance.ts --json
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const ROOT = new URL('../', import.meta.url).pathname;

/** Records dated before this are legacy; the ADRs take effect on this date. */
const POLICY_DATE = '2026-12-12';

/** The four picture types ADR-0018 accepts, and the four it never accepts. */
const IMAGE_ACCEPTED = ['wikimedia', 'manufacturer-authorized', 'generated', 'placeholder'];
const IMAGE_REJECTED = ['unknown', 'google-images', 'pinterest', 'manufacturer-website'];

/** The five 3D types ADR-0019 accepts, and the four it never accepts. */
const MODEL_ACCEPTED = ['cc0', 'cc-by', 'cc-by-sa', 'commercial', 'in-house'];
const MODEL_REJECTED = ['unknown', 'view-only', 'free-for-personal-use', 'sketchfab-free-download'];

/**
 * The names a licence actually carries on disk, mapped to the policy's type. A
 * name that is not here is not silently accepted: an unknown name is a violation,
 * because "we do not recognise it" is not "it is fine".
 */
const MODEL_ALIASES: Record<string, string> = {
  cc0: 'cc0',
  'cc0-1.0': 'cc0',
  'cc-by': 'cc-by',
  'cc-by-4.0': 'cc-by',
  'cc-by-sa': 'cc-by-sa',
  'cc-by-sa-4.0': 'cc-by-sa',
  commercial: 'commercial',
  'in-house': 'in-house',
  'self-made': 'in-house',
  'self made': 'in-house',
  unknown: 'unknown',
  'view-only': 'view-only',
  'free-for-personal-use': 'free-for-personal-use',
  'sketchfab-free-download': 'sketchfab-free-download',
};

/** The index fields a per-model licence file has to repeat exactly. */
const MIRRORED_FIELDS = [
  'license',
  'licenseUrl',
  'sourceUrl',
  'author',
  'attributionText',
  'files',
] as const;

type LicenceRecord = {
  id?: string;
  license?: string;
  licenseUrl?: string;
  licenseType?: string;
  license_type?: string;
  license_url?: string;
  retrievedAt?: string;
  addedAt?: string;
  producedAt?: string;
  files?: string[];
  [field: string]: unknown;
};

const findings = {
  checked: [] as string[],
  skipped: [] as string[],
  legacy: [] as string[],
  violations: [] as string[],
};

const args = new Set(process.argv.slice(2));
const strict = args.has('--strict');
const asJson = args.has('--json');

function violation(message: string): void {
  findings.violations.push(message);
}

function readTable(relativePath: string): LicenceRecord[] | null {
  const absolute = join(ROOT, relativePath);
  if (!existsSync(absolute)) {
    findings.skipped.push(`${relativePath} is not in this checkout`);
    return null;
  }
  try {
    const parsed = JSON.parse(readFileSync(absolute, 'utf8')) as { assets?: LicenceRecord[] };
    return Array.isArray(parsed.assets) ? parsed.assets : [];
  } catch (error) {
    violation(`${relativePath} is not readable JSON: ${(error as Error).message}`);
    return null;
  }
}

function readRecord(relativePath: string): LicenceRecord | null {
  try {
    return JSON.parse(readFileSync(join(ROOT, relativePath), 'utf8')) as LicenceRecord;
  } catch (error) {
    violation(`${relativePath} is not readable JSON: ${(error as Error).message}`);
    return null;
  }
}

function modelType(license: string | undefined): string | null {
  const raw = (license ?? '').trim().toLowerCase();
  return raw ? (MODEL_ALIASES[raw] ?? null) : null;
}

function isModelFile(path: string): boolean {
  return /\.(glb|gltf)$/i.test(path);
}

/** 3D: one licence record per model, and a licence file per model beside it. */
function checkModels(): void {
  const table = readTable('docs/licenses/3d-models.json');
  if (!table) return;
  const models = table.filter((record) => (record.files ?? []).some(isModelFile));
  findings.checked.push(`${models.length} 3D model record(s) in docs/licenses/3d-models.json`);

  const covered = new Set<string>();
  for (const record of models) {
    const id = record.id ?? '(record without an id)';
    const where = `docs/licenses/3d-models.json#${id}`;
    for (const file of record.files ?? []) if (isModelFile(file)) covered.add(file);

    const type = modelType(record.license);
    if (!type) {
      violation(`${where}: licence "${record.license ?? ''}" is not a type ADR-0019 knows`);
      continue;
    }
    if (MODEL_REJECTED.includes(type)) {
      violation(`${where}: licence type "${type}" is rejected by ADR-0019`);
      continue;
    }
    if (!MODEL_ACCEPTED.includes(type)) {
      violation(`${where}: licence type "${type}" is not one ADR-0019 accepts`);
      continue;
    }
    if (type !== 'in-house' && !(record.licenseUrl ?? '').trim()) {
      violation(`${where}: ${type} needs a licence URL and the record has none`);
    }

    const perModelPath = `docs/licenses/3d/${id}.json`;
    if (!existsSync(join(ROOT, perModelPath))) {
      violation(
        `${perModelPath} is missing: ADR-0019 allows no model without its own licence file`,
      );
      continue;
    }
    const perModel = readRecord(perModelPath);
    if (!perModel) continue;
    if (perModel.licenseType !== type) {
      violation(
        `${perModelPath}: licenseType "${perModel.licenseType ?? ''}" does not match the index ("${type}")`,
      );
    }
    for (const field of MIRRORED_FIELDS) {
      const indexValue = JSON.stringify(record[field] ?? null);
      const fileValue = JSON.stringify(perModel[field] ?? null);
      if (indexValue !== fileValue) {
        violation(
          `${perModelPath}: "${field}" has drifted from docs/licenses/3d-models.json#${id}`,
        );
      }
    }
  }
  findings.checked.push(`${covered.size} model file(s) covered by a licence record`);

  const modelsDir = join(ROOT, 'apps/web/public/models');
  if (!existsSync(modelsDir)) {
    findings.skipped.push('apps/web/public/models is not in this checkout');
    return;
  }
  const onDisk = readdirSync(modelsDir, { recursive: true }).filter((entry) =>
    isModelFile(String(entry)),
  );
  for (const entry of onDisk) {
    const path = `apps/web/public/models/${String(entry)}`;
    if (!covered.has(path)) {
      violation(`${path} ships with no licence record: add one to docs/licenses/3d-models.json`);
    }
  }
}

/** Images: every record carries a policy type, a licence URL where one is due. */
function checkImages(): void {
  const table = readTable('docs/licenses/images.json');
  if (!table) return;
  findings.checked.push(`${table.length} image record(s) in docs/licenses/images.json`);

  let classified = 0;
  for (const record of table) {
    const id = record.id ?? '(record without an id)';
    const where = `docs/licenses/images.json#${id}`;
    const type = (record.licenseType ?? record.license_type ?? '').trim().toLowerCase();
    const url = (record.licenseUrl ?? record.license_url ?? '').trim();

    if (type) {
      classified++;
      if (IMAGE_REJECTED.includes(type)) {
        violation(`${where}: licence type "${type}" is rejected by ADR-0018`);
      } else if (!IMAGE_ACCEPTED.includes(type)) {
        violation(`${where}: licence type "${type}" is not one of the four ADR-0018 accepts`);
      } else if (type !== 'generated' && type !== 'placeholder' && !url) {
        violation(`${where}: "${type}" needs a licence URL and the record has none`);
      }
      continue;
    }

    const stamp = (record.addedAt ?? record.retrievedAt ?? record.producedAt ?? '').trim();
    if (stamp >= POLICY_DATE) {
      violation(`${where}: a record dated ${stamp} has no licenseType`);
      continue;
    }
    const stated = (record.license ?? '').trim();
    findings.legacy.push(
      `${where}: predates ADR-0018 (${stamp || 'no date'}); ` +
        (stated ? `licence text "${stated.slice(0, 70)}"` : 'no licence field at all'),
    );
  }
  findings.checked.push(`${classified} image record(s) carry a policy licence type`);
}

type DbClient = {
  connect: () => Promise<void>;
  query: (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  end: () => Promise<void>;
};

/** The five tables that point at asset_licenses, and the status column they share. */
const ASSET_TABLES = [
  'vehicle_images',
  'product_images',
  'media_assets',
  'vehicle_3d_models',
  'assets_3d',
];

/**
 * The database half. It is skipped, with a reason, when there is no database to
 * ask (the quality job has none), and when a table or the approval function is
 * absent. An unreachable database is not skipped: DATABASE_URL being set and
 * failing means the rows were not checked, and an unchecked row is not a pass.
 */
async function checkDatabase(): Promise<void> {
  const url = (process.env.DATABASE_URL ?? '').trim();
  if (!url) {
    findings.skipped.push('database: DATABASE_URL is not set in this environment');
    return;
  }

  type ClientConstructor = new (options: { connectionString: string }) => DbClient;
  let Client: ClientConstructor;
  try {
    const fromDbPackage = createRequire(new URL('../packages/db/package.json', import.meta.url));
    const entry = fromDbPackage.resolve('pg');
    // pg is CommonJS: the class arrives as the default export of the namespace.
    const pg = (await import(pathToFileURL(entry).href)) as {
      Client?: ClientConstructor;
      default?: { Client?: ClientConstructor };
    };
    const loaded = pg.Client ?? pg.default?.Client;
    if (!loaded) throw new Error('pg exposes no Client');
    Client = loaded;
  } catch {
    findings.skipped.push(
      'database: the pg driver is not installed for this checkout (pnpm install), so the rows were not read',
    );
    return;
  }

  const client = new Client({ connectionString: url });
  try {
    await client.connect();
  } catch (error) {
    violation(
      `database: DATABASE_URL is set but the connection failed (${(error as Error).message})`,
    );
    return;
  }

  const query = async (
    sql: string,
    params: unknown[],
  ): Promise<Record<string, unknown>[] | null> => {
    try {
      const result = await client.query(sql, params);
      return result.rows;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === '42P01' || code === '42883') {
        findings.skipped.push(`database: ${(error as Error).message}`);
        return null;
      }
      throw error;
    }
  };

  try {
    for (const table of ASSET_TABLES) {
      const present = await query(`SELECT to_regclass('public.${table}') AS reg`, []);
      if (!present) continue;
      if (!present[0]?.reg) {
        findings.skipped.push(`database: table ${table} does not exist`);
        continue;
      }
      const rows = await query(
        `SELECT count(*)::int AS n FROM ${table} t
           LEFT JOIN asset_licenses l ON l.id = t.license_id
          WHERE t.status = 'published'
            AND (t.license_id IS NULL OR NOT license_is_approved(t.license_id))`,
        [],
      );
      if (!rows) continue;
      const count = Number(rows[0]?.n ?? 0);
      findings.checked.push(`${table}: ${count} published row(s) without an approved licence`);
      if (count > 0) {
        violation(`database: ${count} published row(s) in ${table} without an approved licence`);
      }
    }

    const rejected = [...IMAGE_REJECTED, ...MODEL_REJECTED];
    const badLicences = await query(
      `SELECT id, license_type FROM asset_licenses
        WHERE trim(coalesce(source_url, '')) = '' OR lower(license_type) = ANY($1::text[])`,
      [rejected],
    );
    if (badLicences) {
      findings.checked.push(
        `${badLicences.length} licence row(s) with an empty source_url or a rejected type`,
      );
      for (const row of badLicences) {
        violation(
          `database: asset_licenses ${String(row.id)} has licence_type "${String(
            row.license_type,
          )}" and no usable source_url (the record's licence URL)`,
        );
      }
    }
  } finally {
    await client.end();
  }
}

checkModels();
checkImages();
await checkDatabase();

const failed = findings.violations.length > 0 || (strict && findings.legacy.length > 0);

if (asJson) {
  console.log(JSON.stringify({ ...findings, strict, failed }, null, 2));
} else {
  for (const line of findings.checked) console.log(`checked: ${line}`);
  for (const line of findings.skipped) console.log(`skipped: ${line}`);
  for (const line of findings.legacy) console.log(`legacy debt: ${line}`);
  for (const line of findings.violations) console.log(`VIOLATION: ${line}`);
  console.log(
    `\n${findings.violations.length} violation(s), ` +
      `${findings.legacy.length} legacy record(s) reported, ` +
      `${findings.skipped.length} check(s) skipped`,
  );
  console.log(failed ? 'LICENCE COMPLIANCE: FAIL' : 'LICENCE COMPLIANCE: PASS');
}

process.exit(failed ? 1 : 0);
