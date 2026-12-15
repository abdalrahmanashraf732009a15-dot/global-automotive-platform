// The licence policy in code: one place that decides whether a licence type may be
// recorded. The data (the two allow-lists and the refused classes) lives in
// license-policy.json next to this file; this module only normalizes and judges.
//
// Order 018 (2026-12-14): CC-BY-SA is refused everywhere. Any change to a CC-BY-SA work
// is a derivative, and ShareAlike forces the same licence onto the derivative, which a
// commercial platform cannot accept. The non-commercial and no-derivative classes are
// refused for the same reason: the platform cannot honour their conditions.
//
// Used by tools/licenses/check-licenses.mjs (the asset-file gate) and
// scripts/validate-licenses.ts (the sweep over the database and the tables).
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

export const POLICY = JSON.parse(
  readFileSync(new URL('./license-policy.json', import.meta.url), 'utf8'),
);

/** 'CC-BY-SA-4.0' -> 'CC-BY-SA-4-0'; 'project_generated' -> 'PROJECT-GENERATED'. */
export function normalizeLicenseType(value) {
  return String(value ?? '')
    .trim()
    .replace(/_/g, '-')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase();
}

/** The refused classes a licence type belongs to, empty when it belongs to none. */
export function refusalClasses(value) {
  const key = normalizeLicenseType(value);
  const tokens = key.split('-').filter(Boolean);
  const classes = [];
  if (tokens.includes('SA') || key.includes('SHARE-ALIKE')) classes.push('share-alike');
  if (tokens.includes('NC') || key.includes('NON-COMMERCIAL') || key.includes('NONCOMMERCIAL'))
    classes.push('non-commercial');
  if (tokens.includes('ND') || key.includes('NO-DERIVATIVES')) classes.push('no-derivatives');
  return classes;
}

export function allowedFor(scope) {
  const list = POLICY.scopes[scope];
  if (!list) throw new Error(`unknown licence scope: ${scope}`);
  return list;
}

/**
 * The verdict for one recorded licence type in one scope.
 * A missing type is a refusal too: a record that does not say what its licence is has
 * no licence.
 */
export function checkLicenseType(value, scope = 'media') {
  if (typeof value !== 'string' || value.trim() === '') {
    return { ok: false, reason: 'no licenseType recorded' };
  }
  const classes = refusalClasses(value);
  if (classes.length) {
    return {
      ok: false,
      reason: `refused (${classes.join(' + ')}): ${classes
        .map((c) => POLICY.refusedClasses[c])
        .join('; ')}`,
    };
  }
  const key = normalizeLicenseType(value);
  const allowed = allowedFor(scope);
  if (!allowed.some((entry) => normalizeLicenseType(entry) === key)) {
    return {
      ok: false,
      reason: `'${value}' is not on the ${scope} allow-list (${allowed.join(', ')})`,
    };
  }
  return { ok: true };
}

const FONT_EXT = new Set(['.woff', '.woff2', '.ttf', '.otf']);
// Everything else the tables may list beside an asset: the licence text, a README, a
// thumbnail of the asset itself. They do not decide the record's scope.
const OTHER_ASSET_EXT = new Set([
  '.glb',
  '.gltf',
  '.bin',
  '.hdr',
  '.exr',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.svg',
  '.gif',
  '.avif',
  '.mp4',
  '.webm',
]);

/** A record is a font record when it lists a font file and no other kind of asset. */
export function scopeOfFiles(files) {
  const list = (Array.isArray(files) ? files : []).map((f) => extname(String(f)).toLowerCase());
  const hasFont = list.some((e) => FONT_EXT.has(e));
  const hasOtherAsset = list.some((e) => OTHER_ASSET_EXT.has(e));
  return hasFont && !hasOtherAsset ? 'fonts' : 'media';
}
