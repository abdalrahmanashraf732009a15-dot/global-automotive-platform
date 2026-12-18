/**
 * The shape the gate needs, and the refusal when a row cannot supply it (order 083, item 6).
 *
 * `scripts/models/gate.mjs` decides well: it reads `metadata.title`, `metadata.tags`,
 * `metadata.description`, a licence object, an `inspection` of the file and a `review` of
 * the render. What it cannot do is notice that it was handed none of them. The catalogue's
 * rows carry `name` instead of `title`, no tags, no description, the licence as a display
 * string, and no `review` at all — so `blockedBrand()` searched three empty fields, found
 * nothing, and a Mercedes row scored `pass`. The gate was right; its input was empty.
 *
 * This module is the boundary. `toGateInput()` maps a row into the gate's shape and
 * **throws** listing every field the row cannot supply, so a row never reaches the gate
 * with a hole in it. A caller that wants to publish has to fill the hole first.
 */

/** The fields the gate reads, and what a row has to carry to fill each one. */
export const REQUIRED_METADATA = [
  'title',
  'tags',
  'description',
  'author',
  'modelYear',
  'sourceUrl',
];
export const REQUIRED_INSPECTION = [
  'meshCount',
  'materialCount',
  'imageCount',
  'emptyPrimitives',
  'animations',
  'ok',
  'sha256',
];
export const REQUIRED_REVIEW = ['watermark', 'mesh', 'interior', 'stock', 'realistic', 'sha256'];

export class IncompleteGateInput extends Error {
  /** @param {string[]} missing */
  constructor(id, missing) {
    super(`${id}: the gate cannot judge this row — missing ${missing.join(', ')}`);
    this.name = 'IncompleteGateInput';
    this.id = id;
    this.missing = missing;
  }
}

const present = (v) => v !== undefined && v !== null && v !== '';

/** A licence as the gate wants it: a slug or a label, and a url. */
function licenceOf(row) {
  const raw = row.licence ?? row.license ?? null;
  if (raw && typeof raw === 'object') {
    return {
      slug: raw.slug ?? raw.licenseType ?? null,
      label: raw.label ?? null,
      url: raw.url ?? null,
    };
  }
  /* The catalogue records a display string plus a separate type and url; the gate wants one
     object. A string alone is a label, never a slug. */
  return {
    slug: row.licenceType ?? row.license_type ?? null,
    label: typeof raw === 'string' ? raw : (row.license_label ?? null),
    url: row.licenseUrl ?? row.license_url ?? null,
  };
}

/**
 * A row, in the gate's shape. Throws `IncompleteGateInput` when the row cannot fill it —
 * the message names the row and every missing field, so a pipeline stops on the row that is
 * short rather than accepting it.
 */
export function toGateInput(row) {
  const id = row?.id ?? row?.slug ?? 'unnamed row';
  const missing = [];

  const title = row?.title ?? row?.name ?? null;
  const tags = Array.isArray(row?.tags) ? row.tags : null;
  const description = row?.description ?? row?.attribution ?? null;
  const author = row?.author ?? row?.source?.author ?? null;
  const sourceUrl = row?.source?.url ?? row?.sourceUrl ?? null;
  const modelYear = Number.isInteger(row?.modelYear) ? row.modelYear : null;

  if (!present(title)) missing.push('metadata.title (or name)');
  if (!tags) missing.push('metadata.tags');
  if (!present(description)) missing.push('metadata.description');
  if (!present(author)) missing.push('metadata.author');
  if (!present(sourceUrl)) missing.push('metadata.sourceUrl');
  if (!modelYear) missing.push('metadata.modelYear (a number, not a year in a sentence)');

  const licence = licenceOf(row);
  if (!present(licence.slug) && !present(licence.label))
    missing.push('licence.slug or licence.label');
  if (!present(licence.url)) missing.push('licence.url');

  const inspection = row?.inspection ?? null;
  if (!inspection || typeof inspection !== 'object') {
    missing.push('inspection (the file itself was never read)');
  } else {
    for (const field of REQUIRED_INSPECTION) {
      if (inspection[field] === undefined) missing.push(`inspection.${field}`);
    }
  }

  const review = row?.review ?? null;
  if (!review || typeof review !== 'object') {
    missing.push('review (no visual review recorded for this file)');
  } else {
    for (const field of REQUIRED_REVIEW) {
      if (review[field] === undefined) missing.push(`review.${field}`);
    }
  }

  const targetYear = Number.isInteger(row?.targetYear) ? row.targetYear : null;

  if (missing.length > 0) throw new IncompleteGateInput(id, missing);

  return {
    metadata: {
      title,
      tags,
      description,
      author,
      modelYear,
      sourceUrl,
      /* Optional signals the score reads when a row carries them. */
      /* Passed through as they arrive, not defaulted: `?? false` would report an unmeasured
         signal as a measured one, and the score refuses on "not measured" instead. */
      likeCount: row?.likeCount,
      viewCount: row?.viewCount,
      staffPicked: row?.staffPicked,
      genericBody: row?.genericBody,
    },
    licence,
    inspection,
    review,
    targetYear,
  };
}
