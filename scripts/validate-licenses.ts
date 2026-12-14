/**
 * Licence sweep - the fourth place Order 018 (2026-12-14) is enforced.
 *
 * Order 018 refuses CC-BY-SA everywhere: any change to a CC-BY-SA work - a crop, a resize, the
 * WebP re-encode, a LOD reduction - is a derivative, and ShareAlike forces the same licence onto
 * that derivative, which a commercial platform cannot accept. The non-commercial (NC) and
 * no-derivative (ND) classes are refused for the same reason. One policy,
 * tools/licenses/license-policy.json, and four places that apply it: the upload service, the
 * asset-file gate, migration 0018 (license_is_approved + ck_license_type_refused) and this sweep.
 *
 * Usage:
 *   node --import tsx scripts/validate-licenses.ts              the licence tables (no database)
 *   node --import tsx scripts/validate-licenses.ts --database   every row in asset_licenses
 *
 * The table mode needs no database, so the `quality` CI job runs it. The database mode needs a
 * migrated database and runs in the `database` CI job. It writes nothing and exits 1 on a finding.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import pg from 'pg';
import { checkLicenseType, scopeOfFiles, POLICY } from '../tools/licenses/license-policy.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const TABLES_DIR = join(ROOT, 'docs/licenses');
const DATABASE_MODE = process.argv.includes('--database');

interface Finding {
  where: string;
  problem: string;
}

function printPolicy(): void {
  console.log('Licence policy (tools/licenses/license-policy.json):');
  for (const [scope, list] of Object.entries(POLICY.scopes as Record<string, string[]>)) {
    console.log(`  ${scope}: ${list.join(', ')}`);
  }
  console.log(`  refused classes: ${Object.keys(POLICY.refusedClasses).join(', ')}`);
}

/** The records in docs/licenses/*.json: every one names a type its scope allows. */
function validateTables(): Finding[] {
  const findings: Finding[] = [];
  let records = 0;
  const perType = new Map<string, number>();
  for (const file of readdirSync(TABLES_DIR).filter((f) => f.endsWith('.json'))) {
    const table = JSON.parse(readFileSync(join(TABLES_DIR, file), 'utf8'));
    for (const asset of table.assets ?? []) {
      records++;
      const scope = scopeOfFiles(asset.files);
      const verdict = checkLicenseType(asset.licenseType, scope);
      perType.set(
        asset.licenseType ?? '(none)',
        (perType.get(asset.licenseType ?? '(none)') ?? 0) + 1,
      );
      if (!verdict.ok)
        findings.push({ where: `${file} ${asset.id}`, problem: verdict.reason ?? '' });
    }
  }
  console.log(`\nLicence tables: ${records} records in docs/licenses/*.json`);
  for (const [type, count] of [...perType.entries()].sort()) {
    console.log(`  ${type}: ${count}`);
  }
  return findings;
}

/** Every row in asset_licenses: the types in use, and what sits on them. */
async function validateDatabase(): Promise<Finding[]> {
  const url = process.env.DATABASE_URL;
  if (!url)
    throw new Error('DATABASE_URL is not set: the --database mode needs a migrated database');
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const findings: Finding[] = [];
  try {
    const types = await client.query<{
      license_type: string;
      rows: number;
      verified: number;
      approved: number;
    }>(
      `SELECT license_type,
              count(*)::int AS rows,
              count(*) FILTER (WHERE verification_status = 'verified')::int AS verified,
              count(*) FILTER (WHERE license_is_approved(id))::int AS approved
         FROM asset_licenses
        GROUP BY 1
        ORDER BY 1`,
    );
    console.log(`\nasset_licenses: ${types.rows.length} licence types in use`);
    console.log('  type | rows | verified | approved');
    for (const row of types.rows) {
      console.log(`  ${row.license_type} | ${row.rows} | ${row.verified} | ${row.approved}`);
      const verdict = checkLicenseType(row.license_type, 'media');
      // A data source's own licence ('proprietary-source', 'per-file') is not a media licence and
      // is never approved; it is reported, not failed. A refused class is a failure wherever it is.
      const classes = POLICY.refused.some(
        (refused: string) =>
          refused.toLowerCase().replace(/[^a-z0-9]+/g, '') ===
          row.license_type.toLowerCase().replace(/[^a-z0-9]+/g, ''),
      );
      if (classes) {
        findings.push({
          where: `asset_licenses.license_type = ${row.license_type}`,
          problem:
            'a refused licence type is stored; migration 0018 refuses new rows of this class',
        });
      }
      if (row.approved > 0 && !verdict.ok) {
        findings.push({
          where: `asset_licenses.license_type = ${row.license_type}`,
          problem: `${row.approved} approved row(s) but the type is not on the allow-list`,
        });
      }
    }

    const published = await client.query<{
      license_type: string;
      table_name: string;
      rows: number;
    }>(
      `SELECT l.license_type, 'media_assets' AS table_name, count(*)::int AS rows
         FROM media_assets m JOIN asset_licenses l ON l.id = m.license_id
        WHERE m.status = 'published' GROUP BY 1, 2
       UNION ALL
       SELECT l.license_type, 'vehicle_images', count(*)::int
         FROM vehicle_images m JOIN asset_licenses l ON l.id = m.license_id
        WHERE m.status = 'published' GROUP BY 1
       UNION ALL
       SELECT l.license_type, 'vehicle_3d_models', count(*)::int
         FROM vehicle_3d_models m JOIN asset_licenses l ON l.id = m.license_id
        WHERE m.status = 'published' GROUP BY 1
       UNION ALL
       SELECT l.license_type, 'assets_3d', count(*)::int
         FROM assets_3d m JOIN asset_licenses l ON l.id = m.license_id
        WHERE m.status = 'published' GROUP BY 1
       UNION ALL
       SELECT l.license_type, 'product_images', count(*)::int
         FROM product_images m JOIN asset_licenses l ON l.id = m.license_id
        WHERE m.status = 'published' GROUP BY 1
       ORDER BY 1, 2`,
    );
    console.log(`\npublished content by licence type: ${published.rows.length} combination(s)`);
    for (const row of published.rows) {
      console.log(`  ${row.table_name} | ${row.license_type} | ${row.rows}`);
      const verdict = checkLicenseType(row.license_type, 'media');
      if (!verdict.ok) {
        findings.push({
          where: `published ${row.table_name} rows on ${row.license_type}`,
          problem: verdict.reason ?? '',
        });
      }
    }
    console.log('');
  } finally {
    await client.end();
  }
  return findings;
}

async function main(): Promise<void> {
  printPolicy();
  const findings = DATABASE_MODE ? await validateDatabase() : validateTables();
  for (const f of findings) console.log(`FAIL ${f.where}: ${f.problem}`);
  console.log(
    findings.length === 0
      ? 'LICENCE SWEEP: PASS'
      : `LICENCE SWEEP: FAIL - ${findings.length} finding(s)`,
  );
  process.exit(findings.length === 0 ? 0 : 1);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
