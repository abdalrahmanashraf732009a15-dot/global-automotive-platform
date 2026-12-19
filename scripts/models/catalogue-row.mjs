/**
 * What a gate verdict becomes in the committed catalogue (order 19 Dec 2026, §5).
 *
 * run-batch.mjs used to shape this row inline, and the committed gate re-checked the same row
 * against a different number: the row recorded the absolute score while the validator compared
 * it to the ratio threshold, so a model the gate had accepted could fail the validator. The row
 * is built here instead — one place, with the reason each field exists beside it — and the round
 * trip (gate accepts a candidate -> row -> validator) is a test in
 * `validate-catalogue.test.mjs`, run against the real validator as a subprocess.
 *
 * Two things this module owns, and both are rules the order names:
 *
 *   - the numbers the validator re-checks are the numbers the gate decided on: `ratio` and
 *     `coverage`, with the weight they were measured against, alongside the absolute `score`;
 *   - a row the gate could not judge (`insufficient-data`) is not a catalogue row. `bucketOf()`
 *     says where a verdict's row belongs, so no caller can put an unjudged model in the
 *     published catalogue by falling through an `if`.
 */

/** The two statuses a catalogue row may carry. Everything else belongs somewhere else. */
export const CATALOGUE_STATUSES = ['accepted', 'pending-review'];

/**
 * Which file a verdict's row belongs in.
 *
 * @param {string} status the gate's verdict status
 * @returns {'catalogue'|'unmeasured'|'rejected'}
 */
export function bucketOf(status) {
  if (CATALOGUE_STATUSES.includes(status)) return 'catalogue';
  /* Neither accepted nor refused: the row was not measured enough to judge. It is written
     down, and it is not in the catalogue. */
  if (status === 'insufficient-data') return 'unmeasured';
  return 'rejected';
}

/**
 * A catalogue row for one gated candidate.
 *
 * @param {object} input
 * @param {object} input.candidate the provider candidate (uid, title, author, sourceUrl, …)
 * @param {object} input.verdict   the gate's verdict for it
 * @param {object} input.inspection the GLB facts the verdict was reached on
 * @param {number} input.bytes     the file's size on disk
 * @param {string} input.path      where the file is, as the committed gate will resolve it
 * @param {boolean} input.reviewed whether a visual review was recorded for this hash
 * @param {string} [input.inspectedAt] when the file was read
 */
export function toCatalogueRow({
  candidate,
  verdict,
  inspection,
  bytes,
  path,
  reviewed,
  inspectedAt = new Date().toISOString(),
}) {
  return {
    id: `${candidate.provider}:${candidate.uid}`,
    provider: candidate.provider,
    uid: candidate.uid,
    title: candidate.title,
    author: candidate.author,
    author_url: candidate.authorUrl,
    source_url: candidate.sourceUrl,
    license_type: verdict.licence.licenseType,
    license_url: verdict.licence.licenseUrl,
    attribution: verdict.attribution,
    model_year: candidate.modelYear,
    tags: (candidate.tags ?? []).slice(0, 12),
    /* The gate accepts on the ratio of what was measured; the validator re-checks that number.
       The absolute sum is kept beside it for the report, never instead of it. */
    score: verdict.score,
    ratio: verdict.ratio,
    measured_weight: verdict.max,
    coverage: verdict.coverage,
    score_breakdown: verdict.breakdown,
    status: verdict.status,
    reasons: verdict.reasons,
    file: {
      /* Relative to the catalogue when the file sits under it, absolute when it does not: a row
         whose file is not shipped must not look shipped. */
      path,
      bytes,
      sha256: inspection.sha256,
      triangles: inspection.triangles,
      meshes: inspection.meshCount,
      materials: inspection.materialCount,
      images: inspection.imageCount,
      has_interior: inspection.hasInterior,
      interior_nodes: (inspection.interiorNodes ?? []).slice(0, 8),
      watermark_hints: inspection.watermarkHints,
    },
    /* The interior, written down as a fact rather than implied by a verdict: `present`,
       `absent`, or `unknown` when the inspection did not record it (an older reader). Which of those the catalogue refuses is an
       open owner decision (order 19 Dec 2026, §5 — order 084 decided the opposite and the
       decision to keep or drop it is not on record), so the row carries the fact and the gate
       carries the rule. */
    interior:
      typeof inspection?.hasInterior === 'boolean'
        ? inspection.hasInterior
          ? 'present'
          : 'absent'
        : 'unknown',
    generation: verdict.generation,
    reviewed: Boolean(reviewed),
    inspected_at: inspectedAt,
  };
}
