import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * The display registry, read from the repository (order 027, 2026-12-15).
 *
 * `apps/web/src/data/image-display.json` is the static configuration: which
 * asset records exist, which licence each one carries, and what the owner
 * decided about showing it. `docs/licenses/images.json` is the licence record
 * that names the files behind each asset. This module joins the two and
 * measures the files, so the seed and the validator work from the same facts
 * instead of each reading the JSON its own way.
 *
 * The database is the source of truth for the *state* of a picture: the seed
 * writes the rows this module describes, and `scripts/validate-image-registry.ts`
 * fails when the rows and the registry disagree. The registry stays the
 * configuration a person edits; it is never read by a page at render time.
 */

export type RegistryAsset = {
  id: string;
  display_status: string;
  licence: string | null;
  reason: string | null;
  verified_by: string | null;
  verified_at: string | null;
  /** `archived` for a record that will never ship; absent means `draft`. */
  status?: 'draft' | 'archived';
};

export type Registry = {
  allowed_licences: string[];
  assets: RegistryAsset[];
};

/** The licence families a picture may be displayed under, or null. */
export type LicenceFamily =
  | 'CC0'
  | 'CC-BY'
  | 'Pexels License'
  | 'Unsplash License'
  | 'OWNER-GENERATED'
  | 'PROJECT-GENERATED'
  | 'PUBLIC-DOMAIN';

/**
 * `CC BY 4.0`, `cc-by-4.0` and `cc_by_4_0` are one family; `CC-BY-SA` and the
 * NC variants are none. Underscores are normalised first because the database
 * writes licence types as `owner_generated` while the registry writes
 * `OWNER-GENERATED`.
 */
export function licenceFamily(type: string | null | undefined): LicenceFamily | null {
  if (!type) return null;
  const t = type.trim().toLowerCase().replace(/_/g, '-');
  if (/^cc0([-. ]?\d+(\.\d+)?)?$/.test(t)) return 'CC0';
  if (/^cc-by([-. ]?\d+(\.\d+)?)?$/.test(t)) return 'CC-BY';
  if (['pexels license', 'pexels licence', 'pexels'].includes(t)) return 'Pexels License';
  if (['unsplash license', 'unsplash licence', 'unsplash'].includes(t)) return 'Unsplash License';
  if (['owner-generated', 'owner generated'].includes(t)) return 'OWNER-GENERATED';
  if (['project-generated', 'project generated'].includes(t)) return 'PROJECT-GENERATED';
  if (['public-domain', 'public domain', 'public-domain-us-government'].includes(t))
    return 'PUBLIC-DOMAIN';
  return null;
}

/**
 * The `asset_licenses.license_type` the seed writes for a registry licence.
 *
 * CC0 and CC-BY are written with their version (`CC0-1.0`, `CC-BY-4.0`) because
 * that is the key `license_type_is_allowed()` (migration 0018) accepts: it
 * normalises `CC-BY` to `CC-BY` and looks for `CC-BY-4-0`, so a bare `cc_by`
 * would never be approvable and a CC-BY photograph could never be displayed
 * however carefully it was sourced (order 058 WP59). The version is the one the
 * sources serve today: Commons reports CC0 1.0 and CC BY 4.0, and the older
 * CC BY 2.0 files are recorded as 2.0 on their own row.
 */
export function licenceTypeFor(family: LicenceFamily, version?: string): string {
  if (family === 'CC0') return `CC0-${version ?? '1.0'}`;
  if (family === 'CC-BY') return `CC-BY-${version ?? '4.0'}`;
  if (family === 'PUBLIC-DOMAIN') return 'public-domain';
  return family.toLowerCase().replace(/-/g, '_');
}

/* The repository root, from this file's own location: the seed runs with its
   working directory inside packages/db, so `process.cwd()` would resolve the
   picture paths against packages/db and measure every file as missing (zero
   bytes, the digest of nothing). */
const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

const REGISTRY_PATH = fileURLToPath(
  new URL('../../../apps/web/src/data/image-display.json', import.meta.url),
);
const RECORDS_PATH = fileURLToPath(new URL('../../../docs/licenses/images.json', import.meta.url));

export function readRegistry(): Registry {
  return JSON.parse(readFileSync(REGISTRY_PATH, 'utf8')) as Registry;
}

/** The files `docs/licenses/images.json` records for each asset id. */
export function readRecordFiles(): Map<string, string[]> {
  const records = JSON.parse(readFileSync(RECORDS_PATH, 'utf8')) as {
    assets: { id: string; files?: string[] }[];
  };
  return new Map(records.assets.map((a) => [a.id, a.files ?? []]));
}

const MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  avif: 'image/avif',
  gif: 'image/gif',
};

/**
 * One asset record with the facts of the files behind it.
 *
 * `byte_size` is the total of the files on disk and `checksum` is the SHA-256 of
 * their digests in path order: a record covering twelve hero frames has one row
 * that answers for all twelve, and a file that changes changes the checksum. An
 * asset whose files were all deleted (`img-design-reference-crops`) keeps its
 * record with no bytes and the digest of nothing, rather than a row that claims
 * a file it does not have.
 */
export type AssetFacts = RegistryAsset & {
  licence_family: LicenceFamily | null;
  files: string[];
  byte_size: number;
  checksum: string;
  mime_type: string;
};

export function assetFacts(root = REPO_ROOT): AssetFacts[] {
  const registry = readRegistry();
  const files = readRecordFiles();
  return registry.assets.map((asset) => {
    const paths = [...(files.get(asset.id) ?? [])].sort();
    const digests: string[] = [];
    let byteSize = 0;
    let mime: string | null = null;
    for (const path of paths) {
      const absolute = path.startsWith('/') ? path : `${root}${path}`;
      if (!existsSync(absolute)) continue;
      const bytes = readFileSync(absolute);
      byteSize += bytes.length;
      digests.push(createHash('sha256').update(bytes).digest('hex'));
      const ext = path.split('.').pop()?.toLowerCase() ?? '';
      mime ??= MIME[ext] ?? null;
    }
    return {
      ...asset,
      licence_family: licenceFamily(asset.licence),
      files: paths,
      byte_size: byteSize,
      /* The digest of no files is the digest of the empty input, not a row of
         zeros: it says "there is nothing behind this record" and it is the value
         any reader can reproduce. */
      checksum: createHash('sha256').update(digests.join('')).digest('hex'),
      mime_type: mime ?? 'application/octet-stream',
    };
  });
}
