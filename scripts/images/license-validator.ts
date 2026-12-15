/**
 * Image licence gate — Order 016.
 *
 * CC-BY-SA is refused for images for the same reason it is refused for 3D models: any change
 * (crop, resize, compression) produces a derivative, and ShareAlike requires the derivative to
 * carry the same licence. A commercial site cannot be ShareAlike, so a CC-BY-SA image cannot be
 * used at all. Seven licences are allowed and everything else is refused:
 *
 *   allowed   CC0 · CC-BY (attribution in the footer) · Pexels License · Unsplash License ·
 *             public domain (its own type, added by Order 022: a work whose copyright expired or
 *             never existed is not a CC0 waiver, so the two are never merged)
 *   refused   CC-BY-SA · CC-BY-NC · CC-BY-ND · CC-BY-NC-SA · CC-BY-NC-ND · unknown · copyright
 *
 * `canonicalizeImageLicense` exists because the sources report a licence as a display name
 * ("CC BY 4.0", "CC BY-SA 4.0", "Pexels License"), not as a key. Order 016's snippet lowercases
 * and trims only; the sets and the outcomes are unchanged, the display names are just resolved
 * before the lookup so "CC BY 4.0" is not mistaken for an unknown licence.
 */

export type ImageLicense =
  | 'cc0'
  | 'cc-by'
  | 'cc-by-sa'
  | 'cc-by-nc'
  | 'cc-by-nd'
  | 'cc-by-nc-sa'
  | 'cc-by-nc-nd'
  | 'pexels license'
  | 'unsplash license'
  | 'public domain'
  | 'copyright'
  | 'unknown';

/** Order 016: the only licences an image may be stored under. */
export const ALLOWED_LICENSES: ReadonlySet<string> = new Set([
  'cc0',
  'cc-by',
  'pexels license',
  'unsplash license',
  'public domain',
]);

/** Order 016: refused, with the reason recorded in docs/architecture/image-licensing.md. */
export const REJECTED_LICENSES: ReadonlySet<string> = new Set([
  'cc-by-sa',
  'cc-by-nc',
  'cc-by-nd',
  'cc-by-nc-sa',
  'cc-by-nc-nd',
  'unknown',
  'copyright',
]);

/**
 * Resolve a licence display name to its canonical key. Anything the gate does not recognise is
 * `unknown`, which is refused: an unrecognised licence is not a permissive one.
 *
 * Public domain is its own key, never CC0 (Order 022). A work whose copyright expired or never
 * existed is a different fact from a work that carries a CC0 waiver, and a record has to say which
 * one it is; folding the first into the second would lose that. Order 016's list did not carry it,
 * Order 022 widened the list to include it.
 */
export function canonicalizeImageLicense(raw: string): ImageLicense {
  const value = (raw ?? '')
    .toLowerCase()
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

  if (value === '') {
    return 'unknown';
  }
  if (value.startsWith('pexels')) {
    return 'pexels license';
  }
  if (value.startsWith('unsplash')) {
    return 'unsplash license';
  }
  if (value.includes('all rights reserved') || value.includes('copyright')) {
    return 'copyright';
  }
  // Public domain, kept apart from CC0 on purpose (Order 022).
  if (
    value.includes('public domain') ||
    value.includes('public-domain') ||
    value === 'pd' ||
    value.startsWith('pd-') ||
    value.startsWith('pd ') ||
    value === 'pdm'
  ) {
    return 'public domain';
  }
  if (/^cc[- ]?0\b/.test(value) || /^cc[- ]?zero\b/.test(value)) {
    return 'cc0';
  }
  if (/^cc[- ]?by\b/.test(value)) {
    const modifiers = value
      .replace(/^cc[- ]?by\b/, '')
      .split(/[^a-z]+/)
      .filter(Boolean);
    const parts: string[] = [];
    if (modifiers.includes('nc')) parts.push('nc');
    if (modifiers.includes('sa')) parts.push('sa');
    if (modifiers.includes('nd')) parts.push('nd');
    return `cc-by${parts.map((part) => `-${part}`).join('')}` as ImageLicense;
  }
  return 'unknown';
}

export interface LicenseVerdict {
  ok: boolean;
  reason?: string;
}

/** Order 016's gate. `reason` is present whenever `ok` is false. */
export function validateImageLicense(license: string): LicenseVerdict {
  const canonical = canonicalizeImageLicense(license);

  if (REJECTED_LICENSES.has(canonical)) {
    return {
      ok: false,
      reason: `license '${license}' not allowed for images (must be CC0/CC-BY/Pexels/Unsplash/public domain)`,
    };
  }

  if (!ALLOWED_LICENSES.has(canonical)) {
    return {
      ok: false,
      reason: `license '${license}' unknown (must be CC0/CC-BY/Pexels/Unsplash/public domain)`,
    };
  }

  return { ok: true };
}

/** CC-BY is the only allowed licence that obliges us to credit the author. */
export function requireAttribution(license: string): boolean {
  return canonicalizeImageLicense(license) === 'cc-by';
}

export interface AttributionFields {
  attribution: string;
  sourceUrl: string;
  license: string;
}

/**
 * The line the footer must carry for a CC-BY image, or null when the licence asks for no credit.
 * The author string comes from the source and is kept as reported.
 */
export function attributionLine(image: AttributionFields): string | null {
  if (!requireAttribution(image.license)) {
    return null;
  }
  const author = image.attribution.trim() || 'author not stated by the source';
  return `${author} / ${image.sourceUrl} / CC BY`;
}
