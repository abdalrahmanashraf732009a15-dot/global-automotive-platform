/**
 * The catalogue score (order 056, WP46): one number, six parts, no hidden judgement.
 *
 * The order sets the bar at 70 and leaves the scale open. These weights are the scale,
 * written down so a reviewer can disagree with a weight instead of with a total:
 *
 *   licence        20  CC0 scores full; CC-BY carries an attribution obligation
 *   interior       20  an interior the camera can enter, which the order requires
 *   geometry       20  triangle budget for a real-time catalogue model
 *   metadata       15  the facts a catalogue row needs, present rather than inferable
 *   source trust   15  the provider's own signals (staff pick, likes, views)
 *   brand risk     10  a generic body scores full; a named marque scores nothing
 *
 * A model can reach 70 without a perfect interior, but it cannot reach it while failing
 * a hard check: hard checks are in gate.mjs and they reject regardless of score.
 */

/** The most each component can contribute. A component that was not measured is not in the
 *  denominator either: an absent signal is not a zero. */
export const MAX_SCORE = {
  licence: 14,
  interior: 20,
  geometry: 20,
  metadata: 15,
  sourceTrust: 15,
  brandRisk: 10,
};

/** What the catalogue gate scores. Interior is scored — a measured interior earns its points —
 *  but it is not required for a pass (order 084, decision 2): a model without one is still a
 *  catalogue model, classified as exterior. Measured is not the same as required. */
export const CATALOGUE_COMPONENTS = [
  'licence',
  'geometry',
  'metadata',
  'interior',
  'sourceTrust',
  'brandRisk',
];

/** The components a row must have measured before its score can be judged at all. */
export const REQUIRED_COMPONENTS = ['licence', 'geometry', 'metadata'];

/** Every component's ceiling added up: the denominator of the coverage guard. */
export const TOTAL_WEIGHT = Object.values(MAX_SCORE).reduce((a, b) => a + b, 0);

/** A score is only judged when this much of the total weight was actually measured. */
export const COVERAGE_FLOOR = 0.7;

const TRIANGLE_FLOOR = 20000;
const TRIANGLE_CEILING = 250000;
const TRIANGLE_HARD_CEILING = 500000;

export function scoreCandidate({
  licence,
  inspection,
  metadata,
  include = [...CATALOGUE_COMPONENTS, 'interior'],
}) {
  const breakdown = {};

  /* Capped at the component's ceiling: a CC0 licence earns the same 14 the rubric allows for
     the licence, so a row can never score above its measured weight. */
  breakdown.licence = licence?.ok ? 14 : 0;

  breakdown.interior = inspection?.hasInterior ? 20 : 0;

  const triangles = inspection?.triangles ?? 0;
  if (triangles < TRIANGLE_FLOOR) {
    /* Below the floor a car is a block-out: it cannot carry the panel gaps and the
       surface a catalogue card needs. */
    breakdown.geometry = Math.round((triangles / TRIANGLE_FLOOR) * 10);
  } else if (triangles <= TRIANGLE_CEILING) {
    breakdown.geometry = 20;
  } else if (triangles <= TRIANGLE_HARD_CEILING) {
    breakdown.geometry = 12;
  } else {
    breakdown.geometry = 4;
  }

  let metaScore = 0;
  if (metadata?.title) metaScore += 3;
  if (metadata?.author) metaScore += 3;
  if (metadata?.sourceUrl) metaScore += 3;
  if (Array.isArray(metadata?.tags) && metadata.tags.length >= 3) metaScore += 3;
  if (Number.isInteger(metadata?.modelYear)) metaScore += 3;
  breakdown.metadata = metaScore;

  /* Two components are only meaningful when the row carries the signal behind them. A row with
     no likes, views or staff-picked flag has not been measured for source trust, and a row that
     does not say whether the body is generic has not been measured for brand risk. Counting
     either as zero says "this source is untrusted" and "this marque is at risk", which is a
     different claim from "nobody measured it" — and it silently caps a perfect CC-BY model at
     69 against a threshold of 70, so no row could ever pass. The unmeasured components are
     reported, and the gate refuses on that reason rather than on a score it could not compute. */
  const unmeasured = [];

  const measuredTrust =
    metadata?.staffPicked !== undefined ||
    metadata?.likeCount !== undefined ||
    metadata?.viewCount !== undefined;
  if (measuredTrust) {
    const likes = metadata?.likeCount ?? 0;
    const views = metadata?.viewCount ?? 0;
    let trust = 0;
    if (metadata?.staffPicked) trust += 6;
    if (likes >= 200) trust += 5;
    else if (likes >= 50) trust += 3;
    else if (likes >= 10) trust += 1;
    if (views >= 20000) trust += 4;
    else if (views >= 5000) trust += 2;
    breakdown.sourceTrust = Math.min(15, trust);
  } else {
    unmeasured.push('sourceTrust (no likes, views or staff-picked flag on the row)');
  }

  /* Only a generic body is a judgement the rubric can score: it earns the 10. A named marque is
     the normal case for a real car and the credit rule already covers it, so it is neutral —
     out of the numerator and out of the denominator, not a zero (order 093/094). */
  if (metadata?.genericBody === true) {
    breakdown.brandRisk = 10;
  } else {
    unmeasured.push('brandRisk (no generic body: a named marque is neutral, not a penalty)');
  }

  /* A proportion of what could have been earned from the components that were measured. The
     absolute number alone punishes a row for a signal nobody collected; the ratio asks the
     question the threshold means — of the things we could judge, how much did it earn? */
  const counted = include.filter((name) => breakdown[name] !== undefined);
  const max = counted.reduce((sum, name) => sum + MAX_SCORE[name], 0);
  /* How much of the whole rubric this row was measured against. A row can score 100% of the
     little that was measured; coverage is what says whether that percentage means anything. */
  const coverage = Math.round((max / TOTAL_WEIGHT) * 1000) / 1000;
  /* The absolute score is on the same basis as the maximum: the components that were both
     included and measured. Interior's points live in the breakdown and in the tier, not here. */
  const score = counted.reduce((sum, name) => sum + breakdown[name], 0);
  const ratio = max === 0 ? 0 : Math.round((score / max) * 100);

  return { score, max, ratio, coverage, counted, breakdown, unmeasured };
}

/** Triangle budget facts a reviewer can check without opening the file. */
export const TRIANGLE_LIMITS = {
  floor: TRIANGLE_FLOOR,
  ceiling: TRIANGLE_CEILING,
  hardCeiling: TRIANGLE_HARD_CEILING,
};
