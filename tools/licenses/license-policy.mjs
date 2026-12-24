// The licence policy in code: one place that decides whether a licence type may be
// recorded. The data lives in two files next to this one, and this module only
// normalizes and judges:
//
//   license-policy-2d.json   images, video and fonts. Order 018 (2026-12-14): CC-BY-SA is
//                            refused, because any change to a CC-BY-SA image is a
//                            derivative that would have to carry the same licence.
//   license-policy-3d.json   model files. Order 068 §4 (2026-12-18): CC-BY-SA is allowed,
//                            because the studio publishes the author, the licence and the
//                            licence URL beside the model, which meets ShareAlike instead
//                            of dodging it. NC and ND stay refused in both halves.
//
// A scope belongs to exactly one file, so a caller cannot ask for the 3D rule by
// accident: `scopeOfFiles` decides from the record's own files, and an unknown scope is
// an error rather than a default. Used by tools/licenses/check-licenses.mjs (the
// asset-file gate), scripts/validate-licenses.ts (the sweep over the database and the
// tables) and scripts/models/licence.mjs (the 3D pipeline).
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';

const read = (file) => JSON.parse(readFileSync(new URL(file, import.meta.url), 'utf8'));

export const POLICY_2D = read('./license-policy-2d.json');
export const POLICY_3D = read('./license-policy-3d.json');

const FILES = [POLICY_2D, POLICY_3D];

/**
 * The two files as one view, for callers that report the policy rather than judge a
 * single type (the validator's summary, the docs). Judging goes through policyFor().
 */
export const POLICY = {
  note: 'Two files: license-policy-2d.json (no CC-BY-SA) and license-policy-3d.json (CC-BY-SA allowed).',
  scopes: Object.assign({}, ...FILES.map((f) => f.scopes)),
  refused: [...new Set(FILES.flatMap((f) => f.refused ?? []))],
  refusedClasses: Object.assign({}, ...FILES.map((f) => f.refusedClasses ?? {})),
};

/** The policy file that owns a scope. An unknown scope is an error, never a default. */
export function policyFor(scope) {
  const file = FILES.find((f) => Object.prototype.hasOwnProperty.call(f.scopes, scope));
  if (!file) throw new Error(`unknown licence scope: ${scope}`);
  return file;
}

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
  return policyFor(scope).scopes[scope];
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
  const file = policyFor(scope);
  const refusedHere = Object.keys(file.refusedClasses ?? {});
  const classes = refusalClasses(value).filter((c) => refusedHere.includes(c));
  if (classes.length) {
    return {
      ok: false,
      reason: `refused (${classes.join(' + ')}): ${classes
        .map((c) => file.refusedClasses[c])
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
/* A model record is the 3D half of the policy: the file the studio serves and the bin
   beside a glTF. An HDRI or a texture is not a model - those are still images under the
   2D rule, whatever pipeline they feed. */
const MODEL_EXT = new Set(['.glb', '.gltf', '.bin']);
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

/**
 * The scope a record belongs to, decided from the files it lists:
 * a font record -> fonts, a record that lists a model file -> models3d, anything else -> media.
 */
export function scopeOfFiles(files) {
  const list = (Array.isArray(files) ? files : []).map((f) => extname(String(f)).toLowerCase());
  const hasFont = list.some((e) => FONT_EXT.has(e));
  const hasOtherAsset = list.some((e) => OTHER_ASSET_EXT.has(e));
  if (hasFont && !hasOtherAsset) return 'fonts';
  if (list.some((e) => MODEL_EXT.has(e))) return 'models3d';
  return 'media';
}
