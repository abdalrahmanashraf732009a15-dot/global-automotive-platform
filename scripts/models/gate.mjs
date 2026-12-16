/**
 * The model gate (order 056, WP46): the decision, in one place.
 *
 * The order's rules, and where each one is decided:
 *
 *   licence CC0 or CC-BY, SA/NC/ND refused   licence.mjs (asks tools/licenses/license-policy)
 *   no Mercedes 3D                           brand.mjs
 *   no watermark                             the GLB's own names + a recorded visual review
 *   no mesh defects                          glb.mjs facts, judged here
 *   interior verified                        glb.mjs facts, judged here
 *   stock, not a race or tuned car            a recorded visual review (owner's rule, 17 Dec 2026)
 *   realistic, not a hobby or print mesh      a recorded visual review (owner's rule, 17 Dec 2026)
 *   generation within five years             generationWindow() below
 *   score 70 or above                        score.mjs
 *   license_type + license_url on every row  required by evaluate() before anything else
 *
 * Three outcomes, and the difference between them is the point:
 *
 *   accepted        every check passed, including a visual review recorded against the
 *                   file's hash. This is the only status that may be attached to a car.
 *
 * Stock and realism are the owner's two additions of 17 Dec 2026: no race livery, body
 * kit, aftermarket wheels, sponsor marks or tuned variant, and nothing that reads as a
 * hobby or 3D-print mesh. No script decides them - the recorded visual review does - and
 * a model that fails either is a rejection however well it scores.
 *   pending-review  every check that can be automated passed, and the model is waiting
 *                   for the eyes that no script replaces (watermark and realism).
 *   rejected        something failed, and the reasons say what.
 *
 * A model is never accepted on provider metadata alone: the watermark and the mesh are
 * properties of the file, so a candidate that was not downloaded cannot be accepted.
 */
import { blockedBrand } from './brand.mjs';
import { licenceVerdict, attributionText } from './licence.mjs';
import { scoreCandidate } from './score.mjs';

export const SCORE_THRESHOLD = 70;
export const GENERATION_TOLERANCE_YEARS = 5;

/**
 * The five-year window the order asks for.
 *
 * `modelYear` is the year the model claims (its title or tags). `targetYear` is the year
 * of the catalogue row the model would be attached to. When there is no row yet the
 * window cannot be closed, and the check says so instead of passing: an unlinked model is
 * `unverifiable`, which blocks acceptance but keeps the candidate in the queue.
 */
export function generationWindow({ modelYear, targetYear }) {
  if (!Number.isInteger(modelYear)) {
    return { ok: false, status: 'unverifiable', reason: 'the model does not state a model year' };
  }
  if (!Number.isInteger(targetYear)) {
    return {
      ok: false,
      status: 'unlinked',
      reason: `model year ${modelYear}; no catalogue row to match it against yet`,
    };
  }
  const gap = Math.abs(modelYear - targetYear);
  if (gap > GENERATION_TOLERANCE_YEARS) {
    return {
      ok: false,
      status: 'mismatch',
      reason: `model year ${modelYear} is ${gap} years from the catalogue year ${targetYear}`,
    };
  }
  return { ok: true, status: 'within-window', reason: null, gap };
}

/** Mesh defects the reader can see from the JSON chunk. */
export function meshDefects(inspection) {
  const defects = [];
  if (!inspection?.ok) {
    defects.push(inspection?.error ?? 'the file could not be read');
    return defects;
  }
  if (inspection.triangles === 0) defects.push('no triangles');
  if (inspection.meshCount === 0) defects.push('no meshes');
  if (inspection.emptyPrimitives > 0) {
    defects.push(`${inspection.emptyPrimitives} primitive(s) with no position data`);
  }
  if (inspection.materialCount === 0) defects.push('no materials');
  if (inspection.triangles > 500000) {
    defects.push(`${inspection.triangles} triangles is above the real-time ceiling`);
  }
  return defects;
}

/**
 * Decide one candidate.
 *
 * @param {object} input
 * @param {object} input.metadata     provider metadata (title, author, sourceUrl, tags, counts)
 * @param {object} input.licence      the provider's licence block
 * @param {object} [input.inspection] the GLB facts, when the file was downloaded
 * @param {object} [input.review]     a recorded visual review {watermark, mesh, interior, reviewedAt, reviewer}
 * @param {number|null} [input.targetYear] the catalogue row's year, when one exists
 * @returns {{status: 'accepted'|'pending-review'|'rejected', reasons: {code: string, detail: string}[],
 *   score: number, breakdown: object, licence: object, attribution: string|null,
 *   generation: object, defects: string[]}}
 */
export function evaluate({ metadata, licence, inspection, review, targetYear = null }) {
  const reasons = [];

  const licenceResult = licenceVerdict(licence);
  if (!licenceResult.ok) reasons.push({ code: 'licence', detail: licenceResult.reason });

  const brand = blockedBrand(metadata);
  if (brand.blocked) {
    reasons.push({ code: 'brand', detail: `blocked brand "${brand.brand}" in ${brand.where}` });
  }

  const defects = inspection ? meshDefects(inspection) : [];
  for (const defect of defects) reasons.push({ code: 'mesh', detail: defect });

  if (inspection?.watermarkHints?.length) {
    reasons.push({
      code: 'watermark',
      detail: `names suggesting a mark: ${inspection.watermarkHints.join(', ')}`,
    });
  }

  if (inspection && !inspection.hasInterior) {
    reasons.push({ code: 'interior', detail: 'no interior mesh found in the file' });
  }

  const generation = generationWindow({
    modelYear: metadata?.modelYear ?? null,
    targetYear,
  });
  if (generation.status === 'mismatch' || generation.status === 'unverifiable') {
    reasons.push({ code: 'generation', detail: generation.reason });
  }

  const { score, breakdown } = scoreCandidate({
    licence: licenceResult,
    inspection,
    metadata: { ...metadata, genericBody: Boolean(metadata?.genericBody) },
  });
  if (score < SCORE_THRESHOLD) {
    reasons.push({ code: 'score', detail: `score ${score} is below ${SCORE_THRESHOLD}` });
  }

  /* A review is only evidence for the file it looked at, so it is keyed by the hash. */
  if (!inspection) {
    reasons.push({
      code: 'unverified-file',
      detail: 'the file was not downloaded, so nothing could be checked in it',
    });
  } else if (!review) {
    reasons.push({ code: 'visual-review', detail: 'no visual review recorded for this file' });
  } else if (review.sha256 && review.sha256 !== inspection.sha256) {
    reasons.push({ code: 'visual-review', detail: 'the review belongs to a different file' });
  } else {
    if (review.watermark !== 'clear') {
      reasons.push({ code: 'watermark', detail: `visual review: watermark ${review.watermark}` });
    }
    if (review.mesh !== 'clean') {
      reasons.push({ code: 'mesh', detail: `visual review: mesh ${review.mesh}` });
    }
    if (review.interior !== 'present') {
      reasons.push({ code: 'interior', detail: `visual review: interior ${review.interior}` });
    }
  }

  const hardFailures = reasons.filter((r) => r.code !== 'visual-review');
  const status = hardFailures.length ? 'rejected' : reasons.length ? 'pending-review' : 'accepted';

  return {
    status,
    reasons,
    score,
    breakdown,
    licence: licenceResult,
    attribution: licenceResult.ok
      ? attributionText({
          title: metadata?.title ?? 'untitled',
          author: metadata?.author ?? 'unknown',
          sourceUrl: metadata?.sourceUrl ?? '',
          licenseType: licenceResult.licenseType,
          licenseUrl: licenceResult.licenseUrl,
        })
      : null,
    generation,
    defects,
  };
}
