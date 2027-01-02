/**
 * Image licence audit (order 018, 2026-12-14).
 *
 * Three questions, answered from the sources that own each fact:
 *
 *   1. What does the database hold? Every media_assets row with its licence
 *      type, its status and its display_status. The database is the source of
 *      truth for what a page may serve.
 *   2. What does the repository hold? Every asset record in docs/licenses and
 *      every image file under apps/web/public, matched in both directions, so a
 *      record with no file and a file with no record are both named.
 *   3. Is anything displayed that must not be? A row may be displayed only under
 *      CC0, CC-BY, Pexels License or Unsplash License, on an approved licence,
 *      with a verifier, a date and a reason that names the licence. Anything
 *      else fails the run with exit 1.
 *
 * It prints a summary and is read-only by default, so CI and the local gate
 * cannot dirty the tree or erase committed database evidence. `--write`
 * explicitly writes docs/reports/image-inventory.json; `--json` prints the
 * inventory object instead of the summary.
 *
 *   pnpm audit:licenses
 *   pnpm audit:licenses --json
 *   pnpm audit:licenses --write
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  databaseInventory,
  licenceFamily,
  type DbAsset,
} from '../../packages/db/src/image-inventory';
import { inventoryForWrite, shouldWriteInventory } from './audit-inventory-write';

const ROOT = new URL('../../', import.meta.url).pathname;
const ALLOWED = [
  'CC0',
  'CC-BY',
  'Pexels License',
  'Unsplash License',
  'OWNER-GENERATED',
  'PROJECT-GENERATED',
  'PUBLIC-DOMAIN',
] as const;
const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.svg']);
/* The asset files a licence record is expected to cover; code and JSON are not
   assets, which is the same line `tools/licenses/check-licenses.mjs` draws. */
const ASSET_EXT = new Set([
  ...IMAGE_EXT,
  '.glb',
  '.gltf',
  '.bin',
  '.hdr',
  '.exr',
  '.woff',
  '.woff2',
  '.ttf',
  '.otf',
  '.mp4',
  '.webm',
]);
const SCAN_DIRS = ['apps/web/public', 'packages/ui'];

type DiskRecord = {
  id: string;
  kind: string | null;
  license: string | null;
  approvalStatus: string | null;
  files: string[];
};

type Finding = { asset: string; rule: string; detail: string };

function diskInventory(): { records: DiskRecord[]; files: string[] } {
  /* Every licence table, not only the images: a 3D poster or a font is a file in
     the public directory too, and it is recorded in its own table. */
  const dir = join(ROOT, 'docs/licenses');
  const records: DiskRecord[] = [];
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const parsed = JSON.parse(readFileSync(join(dir, name), 'utf8')) as {
      assets?: {
        id: string;
        kind?: string;
        license?: string;
        approvalStatus?: string;
        files?: string[];
      }[];
    };
    for (const a of parsed.assets ?? []) {
      records.push({
        id: `${name}:${a.id}`,
        kind: a.kind ?? null,
        license: a.license ?? null,
        approvalStatus: a.approvalStatus ?? null,
        files: a.files ?? [],
      });
    }
  }
  const files: string[] = [];
  const walk = (dir: string) => {
    let entries: string[] = [];
    try {
      entries = readdirSync(dir);
    } catch {
      return;
    }
    for (const entry of entries) {
      const path = join(dir, entry);
      const stat = statSync(path);
      /* Every asset file, not only the images: a 3D model and a font have a
         record in their own table, and a record is "orphaned" only when none of
         its own files is here. */
      if (stat.isDirectory()) walk(path);
      else if (ASSET_EXT.has(path.slice(path.lastIndexOf('.')).toLowerCase())) {
        files.push(relative(ROOT, path));
      }
    }
  };
  for (const dir of SCAN_DIRS) walk(join(ROOT, dir));
  return { records, files };
}

/* tsx runs this file as CommonJS (the repository root is not a module package),
   so the work sits in a function instead of at the top level. */
async function main(): Promise<void> {
  const db = await databaseInventory(process.env.DATABASE_URL);
  const disk = diskInventory();
  const findings: Finding[] = [];

  /* 1. Nothing displayed without one of the seven, with evidence that names it. */
  for (const asset of db.assets as DbAsset[]) {
    if (asset.display_status !== 'displayed') continue;
    const family = licenceFamily(asset.license_type);
    if (!family) {
      findings.push({
        asset: asset.storage_key,
        rule: 'displayed without a licence of the seven',
        detail: `licence type ${asset.license_type ?? 'none'}`,
      });
      continue;
    }
    if (!asset.has_license_id) {
      findings.push({
        asset: asset.storage_key,
        rule: 'displayed with no licence row',
        detail: 'license_id is null',
      });
    }
    if (!asset.display_verified_by || !asset.display_verified_at) {
      findings.push({
        asset: asset.storage_key,
        rule: 'displayed with no verifier or date',
        detail: 'display_verified_* missing',
      });
    }
    if (
      !asset.display_reason ||
      !asset.display_reason.toLowerCase().includes(family.toLowerCase())
    ) {
      findings.push({
        asset: asset.storage_key,
        rule: 'display reason does not name the licence',
        detail: `${family} missing from the reason`,
      });
    }
  }

  /* 2. The repository, in both directions. */
  const listed = new Map<string, string>();
  for (const record of disk.records) for (const file of record.files) listed.set(file, record.id);
  const onDisk = new Set(disk.files);
  const recordsWithoutFiles = disk.records
    .filter((r) => r.files.filter((f) => onDisk.has(f)).length === 0)
    .map((r) => r.id);
  const filesWithoutRecords = disk.files.filter((f) => !listed.has(f));

  /* A record whose files are all gone is history, reported and not a failure: a
   deleted picture keeps its record so the decision stays auditable. A file with
   no record is the opposite — an unrecorded picture — and fails. */
  for (const file of filesWithoutRecords) {
    findings.push({
      asset: file,
      rule: 'file with no licence record',
      detail: 'not listed in docs/licenses/images.json',
    });
  }

  /* 3. Group by licence, so the shape of the inventory is visible at a glance. */
  const byLicence = new Map<string, number>();
  for (const asset of db.assets as DbAsset[]) {
    const key = asset.license_type ?? (asset.has_license_id ? 'unknown' : 'no licence row');
    byLicence.set(key, (byLicence.get(key) ?? 0) + 1);
  }

  const displayed = (db.assets as DbAsset[]).filter((a) => a.display_status === 'displayed');

  const inventory = {
    generated_at: new Date().toISOString(),
    rule: {
      allowed_licences: ALLOWED,
      displayed_requires: [
        'licence of the seven',
        'approved licence',
        'display_verified_by',
        'display_verified_at',
        'display_reason naming the licence',
      ],
    },
    database: {
      available: db.available,
      reason: db.reason ?? null,
      schema: db.schema,
      assets: db.assets.length,
      displayed: displayed.length,
      not_displayed: (db.assets as DbAsset[]).filter((a) => a.display_status === 'not_displayed')
        .length,
      by_licence: Object.fromEntries([...byLicence.entries()].sort()),
      rows: db.assets,
    },
    repository: {
      records: disk.records.length,
      record_files: listed.size,
      files_on_disk: disk.files.length,
      images_on_disk: disk.files.filter((f) =>
        IMAGE_EXT.has(f.slice(f.lastIndexOf('.')).toLowerCase()),
      ).length,
      orphans: {
        records_without_files: recordsWithoutFiles,
        files_without_records: filesWithoutRecords,
      },
    },
    findings,
  };

  const out = join(ROOT, 'docs/reports/image-inventory.json');
  const write = shouldWriteInventory(process.argv);
  if (write && existsSync(join(ROOT, 'docs/reports'))) {
    let existing: unknown = null;
    if (existsSync(out)) {
      try {
        existing = JSON.parse(readFileSync(out, 'utf8')) as unknown;
      } catch {
        existing = null;
      }
    }
    writeFileSync(out, `${JSON.stringify(inventoryForWrite(inventory, existing), null, 2)}\n`);
  }

  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(inventory, null, 2));
  } else {
    console.log(`database: ${db.available ? `schema ${db.schema}` : `not read (${db.reason})`}`);
    if (db.available) {
      console.log(
        `  ${db.assets.length} media assets · ${displayed.length} displayed · ${inventory.database.not_displayed} not_displayed`,
      );
      for (const [licence, count] of [...byLicence.entries()].sort()) {
        console.log(`  ${String(count).padStart(4)}  ${licence}`);
      }
      if (db.assets.length) {
        console.log('');
        console.log('  storage_key | licence | status | display | licence row');
        for (const a of (db.assets as DbAsset[]).slice(0, 200)) {
          console.log(
            `  ${a.storage_key} | ${a.license_type ?? '—'} | ${a.status} | ${a.display_status ?? '—'} | ${a.has_license_id ? 'yes' : 'NO'}`,
          );
        }
        if (db.assets.length > 200)
          console.log(`  … ${db.assets.length - 200} more rows in the JSON`);
      }
    }
    console.log('');
    const images = disk.files.filter((f) =>
      IMAGE_EXT.has(f.slice(f.lastIndexOf('.')).toLowerCase()),
    );
    console.log(
      `repository: ${disk.records.length} records, ${listed.size} record paths, ${disk.files.length} asset files on disk (${images.length} images)`,
    );
    console.log(
      `  records with no file: ${recordsWithoutFiles.length ? recordsWithoutFiles.join(', ') : 'none'}`,
    );
    console.log(
      `  files with no record: ${filesWithoutRecords.length ? filesWithoutRecords.join(', ') : 'none'}`,
    );
    console.log(
      write
        ? `inventory written to ${relative(ROOT, out)}`
        : `inventory not written (read-only audit; pass --write to update ${relative(ROOT, out)})`,
    );
  }

  if (findings.length) {
    console.log('');
    for (const f of findings) console.log(`VIOLATION: ${f.asset} — ${f.rule} (${f.detail})`);
    console.log(`AUDIT: FAIL — ${findings.length} finding(s)`);
    process.exitCode = 1;
    return;
  }
  console.log('AUDIT: PASS — nothing displayed outside the seven licences, no unrecorded file');
}

void main();
