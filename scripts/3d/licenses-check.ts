/**
 * Model licences for the 3D selection (M1 WP7).
 *
 * The platform is commercial, so a model may only be used when its licence
 * allows commercial use and modification. That is this list and nothing else:
 *
 *   CC0        public domain, no conditions
 *   CC-BY      attribution
 *   CC-BY-SA   attribution, share-alike
 *   COMMERCIAL an explicit commercial licence from the source
 *
 * Everything else is refused, including the two states that are not licences at
 * all: UNKNOWN (the source does not say) and VIEW-ONLY (the model cannot be
 * downloaded, so it cannot be shipped). CC-BY-ND is refused because the studio
 * modifies geometry, and every NC variant is refused because the platform is
 * commercial.
 *
 *     node --experimental-strip-types scripts/3d/licenses-check.ts \
 *       [--root data/3d-candidates]
 *
 * The CLI exits 1 when any selected.json carries a licence outside the list or a
 * price above zero, and prints one line per file either way.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export const ALLOWED_LICENSES = ['CC0', 'CC-BY', 'CC-BY-SA', 'COMMERCIAL'] as const;

export type AllowedLicense = (typeof ALLOWED_LICENSES)[number];
export type License =
  | AllowedLicense
  | 'CC-BY-ND'
  | 'CC-BY-NC'
  | 'CC-BY-NC-SA'
  | 'CC-BY-NC-ND'
  | 'UNKNOWN'
  | 'VIEW-ONLY';

/** Sketchfab's label for each licence, mapped onto the names this project uses. */
export const SKETCHFAB_LICENSE_BY_LABEL: Record<string, License> = {
  'CC0 Public Domain': 'CC0',
  'CC Attribution': 'CC-BY',
  'CC Attribution-ShareAlike': 'CC-BY-SA',
  'CC Attribution-NoDerivs': 'CC-BY-ND',
  'CC Attribution-NonCommercial': 'CC-BY-NC',
  'CC Attribution-NonCommercial-ShareAlike': 'CC-BY-NC-SA',
  'CC Attribution-NonCommercial-NoDerivs': 'CC-BY-NC-ND',
};

export function normalizeSketchfabLicense(
  label: string | undefined,
  slug: string | undefined,
): License {
  if (label && SKETCHFAB_LICENSE_BY_LABEL[label]) return SKETCHFAB_LICENSE_BY_LABEL[label];
  if (slug === 'cc0') return 'CC0';
  if (slug === 'by') return 'CC-BY';
  if (slug === 'by-sa') return 'CC-BY-SA';
  if (slug === 'by-nd') return 'CC-BY-ND';
  if (slug === 'by-nc') return 'CC-BY-NC';
  if (slug === 'by-nc-sa') return 'CC-BY-NC-SA';
  if (slug === 'by-nc-nd') return 'CC-BY-NC-ND';
  return 'UNKNOWN';
}

export function isAllowedLicense(license: string): license is AllowedLicense {
  return (ALLOWED_LICENSES as readonly string[]).includes(license);
}

/** Why a licence is refused, in the words the report uses. */
export function refusalReason(license: string): string | null {
  if (isAllowedLicense(license)) return null;
  switch (license) {
    case 'UNKNOWN':
      return 'licence unknown: the source does not say, and an unclear licence is a refusal';
    case 'VIEW-ONLY':
      return 'view-only: the model cannot be downloaded, so it cannot be shipped';
    case 'CC-BY-ND':
      return 'CC-BY-ND forbids derivatives, and the studio modifies geometry';
    default:
      return `${license} forbids commercial use, and the platform is commercial`;
  }
}

export interface SelectedRecord {
  license?: string;
  price?: number;
}

function collectSelectedFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const path = join(dir, entry);
      if (statSync(path).isDirectory()) walk(path);
      else if (entry === 'selected.json') out.push(path);
    }
  };
  walk(root);
  return out.sort();
}

export function main(argv: string[]): number {
  let root = 'data/3d-candidates';
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root') {
      root = argv[i + 1];
      i += 1;
    }
  }

  const files = collectSelectedFiles(root);
  if (files.length === 0) {
    console.error(`licenses-check: no selected.json under ${root}`);
    return 1;
  }

  let failures = 0;
  for (const file of files) {
    const record = JSON.parse(readFileSync(file, 'utf8')) as SelectedRecord;
    const license = record.license ?? 'UNKNOWN';
    const price = record.price ?? 0;
    const refusal = refusalReason(license);
    if (refusal) {
      failures += 1;
      console.log(`REFUSED  ${file}  licence=${license}  (${refusal})`);
    } else if (price > 0) {
      failures += 1;
      console.log(`REFUSED  ${file}  price=${price}  (the budget is zero)`);
    } else {
      console.log(`ok       ${file}  licence=${license}  price=${price}`);
    }
  }

  console.log(`${files.length} selected models, ${failures} refused`);
  return failures === 0 ? 0 : 1;
}

if (process.argv[1] && process.argv[1].endsWith('licenses-check.ts')) {
  process.exit(main(process.argv.slice(2)));
}
