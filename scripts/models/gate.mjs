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
 * An interior is a requirement again (order 19 Dec 2026, §5): order 084's decision to make it
 * a classification rather than a condition of entry is not adopted, because no owner decision
 * for it is on record. Exterior models are refused and the decision is reported, not assumed.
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
import {
  CATALOGUE_COMPONENTS,
  COVERAGE_FLOOR,
  REQUIRED_COMPONENTS,
  TOTAL_WEIGHT,
  scoreCandidate,
} from './score.mjs';

/** The threshold is a percentage of what could be measured, not an absolute sum: a component
 *  nobody collected is not in the denominator (order 084, decision 1). */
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

/**
 * Markers that mean the car is not stock (owner's rule, 18 Dec 2026).
 *
 * The owner's point was that this has to be enforced, not described: a modified car is
 * rejected automatically, before any human review, with no exception. These patterns run
 * over the listing's title and tags and over the mesh's own node names, because a body kit
 * often shows up only in the geometry.
 *
 * Deliberately narrow: "spoiler" alone is stock on plenty of cars, so only the add-on
 * forms match; "sport" never matches at all; and a factory fast variant is not a
 * modification, so "GT4" on its own passes while "GT3 R" and "GT4 RS Clubsport" do not.
 */
const MODIFIED = [
  {
    re: /\b(wide[- ]?body|body ?kit|aero ?kit|splitter kit|spoiler kit)\b/i,
    why: 'body kit or aero add-ons',
  },
  { re: /\b(roll ?cage|roll ?bar)\b/i, why: 'roll cage' },
  {
    re: /\b(gt3 ?r|gt4 ?rs|gt4 ?clubsport|clubsport|cup car|lm ?gt|le ?mans|race ?car|racecar|rally|time attack|drift ?car)\b/i,
    why: 'race or competition build',
  },
  { re: /\b(livery|sponsor(?:ed|ship)?|decal set)\b/i, why: 'race livery or sponsor marks' },
  {
    re: /\b(tuned|tuning|stance|slammed|bagged|modified build|custom build|restomod)\b/i,
    why: 'modified build',
  },
  { re: /\b(rwb|liberty walk|brabus|mansory|amg black series)\b/i, why: 'tuner build' },
  { re: /\b(big ?wing|rear wing kit|wing kit)\b/i, why: 'aftermarket wing' },
];

/**
 * Markers that mean the file is a hobby, print or block-out mesh rather than a car.
 *
 * The owner rejected the first three models as "toys, not real cars". That judgement was
 * right and it was arrived at by eye, so the rule here catches the cases a script can
 * catch with confidence - print and scale-model kits, low-poly and toy meshes, and files
 * too light to carry panel gaps - and leaves the rest to the recorded visual review,
 * which cannot be skipped.
 */
const NOT_REALISTIC = [
  {
    re: /\b(1:\d{1,3}|scale model|model kit|3d print(?:able)?|stl)\b/i,
    why: 'print or scale-model mesh',
  },
  {
    re: /\b(low[- ]?poly|lowpoly|block ?out|voxel|cartoon|toon|toy)\b/i,
    why: 'low-poly or toy mesh',
  },
];

/** Below this a car cannot carry the surface and panel gaps a catalogue card needs. */
const REALISM_TRIANGLE_FLOOR = 20000;

/**
 * At or above this, the mesh outranks its tag (owner's rule, 18 Dec 2026).
 *
 * Seven models carry a "low poly" tag from their author while the mesh runs from 160k to
 * 634k triangles: the tag is wrong and the mesh is the truth. So a low-poly, print or
 * scale-model marker is a hard rejection only while the mesh is also light - under this
 * ceiling. A heavy mesh is judged on itself, and the visual review still has to happen
 * before anything is accepted.
 */
const REALISM_MARKER_CEILING = 100000;

/** Does the listing or the mesh say the car has been modified? */
export function stockVerdict(metadata, inspection) {
  const haystacks = [
    ['title', metadata?.title ?? ''],
    ['tags', Array.isArray(metadata?.tags) ? metadata.tags.join(' ') : ''],
    ['mesh node names', Array.isArray(inspection?.nodeNames) ? inspection.nodeNames.join(' ') : ''],
    [
      'material names',
      Array.isArray(inspection?.materialNames) ? inspection.materialNames.join(' ') : '',
    ],
  ];
  for (const [where, text] of haystacks) {
    for (const { re, why } of MODIFIED) {
      const hit = text.match(re);
      if (hit) return { ok: false, reason: `${why} found in ${where}: "${hit[0]}"` };
    }
  }
  return { ok: true, reason: null };
}

/**
 * Does anything say this is not a car that reads as real?
 *
 * The mesh decides, the tag advises (owner's rule, 18 Dec 2026). A file under the triangle
 * floor is rejected on its own weight. A low-poly, print or scale-model marker is a hard
 * rejection only while the mesh is under the marker ceiling; a heavy mesh carries its own
 * evidence and goes to the visual review like any other. A marker with no inspected file
 * is not a rejection on its own - the review is what settles it.
 */
export function realismVerdict(metadata, inspection) {
  const triangles = inspection?.ok ? (inspection.triangles ?? 0) : 0;

  if (triangles > 0 && triangles < REALISM_TRIANGLE_FLOOR) {
    return {
      ok: false,
      reason: `${triangles} triangles is below the ${REALISM_TRIANGLE_FLOOR} a car needs to read as real`,
    };
  }

  const haystacks = [
    ['title', metadata?.title ?? ''],
    ['tags', Array.isArray(metadata?.tags) ? metadata.tags.join(' ') : ''],
  ];
  for (const [where, text] of haystacks) {
    for (const { re, why } of NOT_REALISTIC) {
      const hit = text.match(re);
      if (!hit) continue;
      if (triangles >= REALISM_MARKER_CEILING) {
        /* The tag says toy, the mesh says otherwise: the mesh wins, and the review decides. */
        continue;
      }
      return {
        ok: false,
        reason: `${why} found in ${where}: "${hit[0]}"${
          triangles > 0
            ? `, and the mesh is light at ${triangles} triangles`
            : ' (no file inspected, so the review decides)'
        }`,
      };
    }
  }
  return { ok: true, reason: null };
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
 * @param {object} [input.review]     a recorded visual review {watermark, mesh, interior, stock, realistic, reviewedAt, reviewer}
 * @param {number|null} [input.targetYear] the catalogue row's year, when one exists
 * @returns {{status: 'accepted'|'pending-review'|'rejected', reasons: {code: string, detail: string}[],
 *   score: number, ratio: number, max: number, unmeasured: string[], studioTier: string,
 *   breakdown: object, licence: object, attribution: string|null,
 *   generation: object, defects: string[]}}
 */
export function evaluate({ metadata, licence, inspection, review, targetYear = null }) {
  const reasons = [];

  const licenceResult = licenceVerdict(licence);
  if (!licenceResult.ok) reasons.push({ code: 'licence', detail: licenceResult.reason });

  /* The owner's two hard gates (18 Dec 2026): enforced here, before the score and before
     any review, so no score and no reviewer can carry a modified or toy car through. */
  const stock = stockVerdict(metadata, inspection);
  if (!stock.ok) reasons.push({ code: 'stock', detail: stock.reason });

  const realism = realismVerdict(metadata, inspection);
  if (!realism.ok) reasons.push({ code: 'realism', detail: realism.reason });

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

  /* Order 084, decision 2 turned a missing interior from a rejection into a classification
     (studioTier exterior). Order 19 Dec 2026, §5 refuses to adopt that change without an
     explicit decision from the owner: the decision is not on record, so the earlier rule
     stands and an exterior model is not a catalogue model. The tier is still read from the
     file — it just describes a row that is refused, not one that is accepted. */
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

  /* `genericBody` is passed through as it arrives: Boolean(undefined) is false, which would
     report an unmeasured brand risk as a measured zero. */
  /* Judged on the ratio of what was measured (order 084, decision 1): the numerator and the
     denominator are the same components, so a signal nobody collected cannot read as a zero.
     Interior is measured and scored here like the rest; the requirement that a model has one
     is the hard `interior` check above, not this weighting. */
  const scored = scoreCandidate({
    licence: licenceResult,
    inspection,
    metadata,
    include: CATALOGUE_COMPONENTS,
  });
  const { score, ratio, max, coverage, counted, breakdown, unmeasured } = scored;
  const notMeasured = unmeasured.length ? `; not measured: ${unmeasured.join('; ')}` : '';
  /* Three different things, and the verdict names all three:
     - measured: the components this row was actually measured against, interior included;
     - required: the components a row must have before any judgement is possible;
     - scored:   the measured components whose points count toward the ratio.
     A component can be measured and scored without being required: an interior is. */
  const missingRequired = REQUIRED_COMPONENTS.filter((name) => breakdown[name] === undefined);
  /* Two separate judgements, and they must not be confused: a row measured against too little
     of the rubric has no score to judge, and saying "rejected" for it would read as a verdict
     on the car. */
  if (missingRequired.length > 0) {
    reasons.push({
      code: 'insufficient-data',
      detail: `not enough data: no ${missingRequired.join(', ')} measured; the score needs ${REQUIRED_COMPONENTS.join(', ')}`,
    });
  } else if (coverage < COVERAGE_FLOOR) {
    reasons.push({
      code: 'insufficient-data',
      detail: `not enough data: coverage ${Math.round(coverage * 100)}% of ${TOTAL_WEIGHT} (measured weight ${max}), below ${Math.round(COVERAGE_FLOOR * 100)}%${notMeasured}`,
    });
  } else if (ratio < SCORE_THRESHOLD) {
    reasons.push({
      code: 'score',
      detail: `score ${ratio}% of the ${max} measured (absolute ${score}), below ${SCORE_THRESHOLD}%; coverage ${Math.round(coverage * 100)}%${notMeasured}`,
    });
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
    /* Restored with the mesh check above: the review has to have seen a cabin, and a review
       that says it did not is a rejection whatever the file's node names say. */
    if (review.interior !== 'present') {
      reasons.push({ code: 'interior', detail: `visual review: interior ${review.interior}` });
    }
    /* Order 068 §1 (18 Dec 2026): the owner's two gates are execution, not description. The
       reviewer records the judgement in the review itself, and this is where it is read:
       - a review that records the car as modified or as a toy has judged it out, and that is a
         rejection, the same as a modified title or a print-kit tag;
       - a review that does not record the judgement at all is incomplete, so the model stays
         pending. Nothing is accepted on a review that does not say these two things. */
    if (review.stock === undefined) {
      reasons.push({ code: 'visual-review', detail: 'visual review: stock not recorded' });
    } else if (review.stock !== 'stock') {
      reasons.push({ code: 'stock', detail: `visual review: stock ${review.stock}` });
    }
    if (review.realistic === undefined) {
      reasons.push({ code: 'visual-review', detail: 'visual review: realistic not recorded' });
    } else if (review.realistic !== 'realistic') {
      reasons.push({ code: 'realism', detail: `visual review: realistic ${review.realistic}` });
    }
  }

  /* `insufficient-data` is not a rejection: it says the row was not measured enough to judge.
     A hard failure anywhere still rejects, whatever the coverage. */
  const hardFailures = reasons.filter(
    (r) => r.code !== 'visual-review' && r.code !== 'insufficient-data',
  );
  const status = hardFailures.length
    ? 'rejected'
    : reasons.some((r) => r.code === 'insufficient-data')
      ? 'insufficient-data'
      : reasons.length
        ? 'pending-review'
        : 'accepted';

  /* A model with an interior is a full studio model; one without is an exterior model. The
     tier follows the file, never the listing, so a row cannot claim an interior it lacks. */
  const studioTier = inspection?.hasInterior ? 'full' : 'exterior';

  return {
    status,
    reasons,
    /* Absolute score, the weight it was measured against, the normalised percentage, and how
       much of the 94-point rubric that weight represents. */
    absolute: score,
    measuredWeight: max,
    normalized: ratio,
    coverage,
    measured: counted,
    required: REQUIRED_COMPONENTS,
    scored: counted,
    score,
    ratio,
    max,
    unmeasured,
    studioTier,
    breakdown: scored.breakdown,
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
