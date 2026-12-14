/**
 * Score the 3D model candidates (M1 WP7, order 010 §1.1).
 *
 * Seven criteria, 100 points of weight:
 *
 *   interior        25   an interior a visitor can look at
 *   realism         20   polygon bands
 *   licence         15   CC0 15, CC-BY 12, commercial 15
 *   free            10   zero price
 *   materials        5   the model carries materials
 *   renderQuality   10   a studio render, or at least a clean one
 *   generationMatch 15   current generation scores full, older scores less
 *
 * A candidate is **rejected**, not scored, when:
 *
 *   - its licence is CC-BY-NC, CC-BY-ND, CC-BY-SA, unknown or view-only
 *   - it costs anything: `rejected - price: $X`
 *   - it carries a watermark from a known stock source
 *   - the mesh is defective (checked on the downloaded GLB)
 *   - the car is 20 years old or more
 *   - it is not the brand and model that was asked for
 *   - the brand's 3D rights are refused (Mercedes-Benz: data and name allowed,
 *     3D rejected on 2026-12-09)
 *
 *   node --experimental-strip-types scripts/3d/compare-models.ts \
 *     --in data/3d-candidates/bmw-3-series/all-candidates.json
 */

import { readFileSync } from 'node:fs';

import { refusalReason } from './licenses-check.ts';
import type { CandidateFile, ModelCandidate } from './search-models.ts';

export const WEIGHTS = {
  interior: 25,
  realism: 20,
  license: 15,
  free: 10,
  materials: 5,
  renderQuality: 10,
  generationMatch: 15,
} as const;

/** The weights add up to 100 (order 011 §1), so the score is already out of 100. */
export const WEIGHT_TOTAL = Object.values(WEIGHTS).reduce((sum, value) => sum + value, 0);
export const TARGET_SCORE = 70;
export const MAX_MODEL_AGE_YEARS = 10;

/** Brands whose 3D assets are refused by the rights decision, data and name aside. */
export const BRAND_3D_REFUSED: Record<string, string> = {
  'mercedes-benz':
    'Mercedes-Benz 3D is refused (rights refused 2026-12-09); the catalogue keeps the data and the name only',
};

export interface Subject {
  brand: string;
  model: string;
}

export interface Score {
  /** Normalised to 100. */
  total: number;
  /** The raw points out of WEIGHT_TOTAL, before normalisation. */
  raw: number;
  breakdown: {
    interior: number;
    realism: number;
    license: number;
    free: number;
    materials: number;
    renderQuality: number;
    generationMatch: number;
  };
  reasons: string[];
  rejected: boolean;
  rejectionReason: string | null;
}

const EMPTY = {
  interior: 0,
  realism: 0,
  license: 0,
  free: 0,
  materials: 0,
  renderQuality: 0,
  generationMatch: 0,
};

function refuse(reason: string): Score {
  return {
    total: 0,
    raw: 0,
    breakdown: { ...EMPTY },
    reasons: [],
    rejected: true,
    rejectionReason: reason,
  };
}

/** Tokens a title or tag has to carry for the model to be the car we asked for. */
export function subjectTokens(subject: Subject): { brand: string[]; model: string[] } {
  const normalize = (value: string): string =>
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const brandAliases: Record<string, string[]> = {
    'mercedes-benz': ['mercedes', 'benz'],
    chevrolet: ['chevrolet', 'chevy'],
    mg: ['mg'],
  };
  const brand = brandAliases[subject.brand] ?? [normalize(subject.brand)];
  const model = normalize(subject.model)
    .split(' ')
    .filter((token) => token.length >= 3);
  return { brand, model };
}

export function subjectRefusal(candidate: ModelCandidate, subject: Subject): string | null {
  const haystack = [candidate.title, ...(candidate.tags ?? [])].join(' ').toLowerCase();
  const tokens = subjectTokens(subject);
  if (!tokens.brand.some((token) => haystack.includes(token))) {
    return `not a ${subject.brand}: the title and tags never name it`;
  }
  if (tokens.model.length > 0 && !tokens.model.some((token) => haystack.includes(token))) {
    return `not a ${subject.model}: the title and tags never name it`;
  }
  return null;
}

export function realismPoints(polygons: number): { points: number; reason: string } {
  if (polygons > 100_000)
    return { points: WEIGHTS.realism, reason: `+${WEIGHTS.realism} high poly` };
  if (polygons > 50_000)
    return {
      points: WEIGHTS.realism * 0.7,
      reason: `+${(WEIGHTS.realism * 0.7).toFixed(1)} medium poly`,
    };
  if (polygons > 20_000)
    return {
      points: WEIGHTS.realism * 0.4,
      reason: `+${(WEIGHTS.realism * 0.4).toFixed(1)} low poly`,
    };
  return { points: 0, reason: '0 very low poly' };
}

export function generationPoints(
  modelYear: number | undefined,
  currentYear: number,
  source: 'title' | 'tags' | 'none' | undefined = 'title',
): { points: number; reason: string; tooOld: boolean } {
  if (!modelYear)
    return { points: 0, reason: '0 unknown generation (year not stated)', tooOld: false };
  if (source === 'tags')
    return {
      points: 0,
      reason: `0 generation: the only year (${modelYear}) is a tag, not a stated model year`,
      tooOld: false,
    };
  const age = currentYear - modelYear;
  if (age <= 5)
    return {
      points: WEIGHTS.generationMatch,
      reason: `+${WEIGHTS.generationMatch} current generation`,
      tooOld: false,
    };
  if (age <= MAX_MODEL_AGE_YEARS)
    return {
      points: WEIGHTS.generationMatch * 0.5,
      reason: `+${WEIGHTS.generationMatch * 0.5} recent generation (${age} years)`,
      tooOld: false,
    };
  return {
    points: 0,
    reason: `${age} years old, past the ${MAX_MODEL_AGE_YEARS}-year limit: not a current generation`,
    tooOld: true,
  };
}

export function scoreCandidate(
  candidate: ModelCandidate,
  currentYear = 2026,
  subject?: Subject,
): Score {
  const licenseRefusal = refusalReason(candidate.license);
  if (licenseRefusal) return refuse(licenseRefusal);
  if (candidate.price > 0) return refuse(`rejected - price: $${candidate.price}`);
  // The preview image is evidence, not decoration: the reviewer refused the first
  // selection because three chosen models had Sketchfab's grey placeholder scored as a
  // render. No real image, a placeholder, a watermark, a clay render or a frame too
  // dark to judge all refuse the model outright.
  const image = candidate.thumbnailCheck;
  if (!image) return refuse('image: the preview was never downloaded and checked');
  // Order 023 B.5: verdictStrictClay is the final verdict. A preview with saturation
  // under 2.0, or under 3.0 with a colour spread under 5.0, is clay and refuses the
  // model even when the looser check called it a studio render.
  const imageVerdict = image.verdictStrictClay ?? image.verdict;
  if (imageVerdict.startsWith('rejected'))
    return refuse(`image ${imageVerdict.slice(9)}: ${image.strictClayNote || image.notes}`);
  if (candidate.hasWatermark)
    return refuse(`watermark: ${candidate.watermarkEvidence || 'detected'}`);
  if (candidate.hasMeshDefects) return refuse(`mesh defects: ${candidate.meshNotes || 'detected'}`);
  if (subject && BRAND_3D_REFUSED[subject.brand]) return refuse(BRAND_3D_REFUSED[subject.brand]);
  if (subject) {
    const subjectIssue = subjectRefusal(candidate, subject);
    if (subjectIssue) return refuse(subjectIssue);
  }

  const generation = generationPoints(candidate.modelYear, currentYear, candidate.modelYearSource);
  if (generation.tooOld) return refuse(generation.reason);

  const reasons: string[] = [];
  const breakdown = { ...EMPTY };

  // Interior only counts when the GLB itself carries interior nodes; a metadata claim is
  // not evidence (three Chery candidates claimed an interior and had no interior node).
  if (candidate.hasInterior && candidate.interiorEvidence?.source === 'glb-node-names') {
    breakdown.interior = WEIGHTS.interior;
    reasons.push(`+${WEIGHTS.interior} interior (verified in the GLB)`);
  } else if (candidate.hasInterior) {
    reasons.push('0 interior: claimed in metadata only, not verified in the GLB');
  }

  const realism = realismPoints(candidate.polygons);
  breakdown.realism = realism.points;
  reasons.push(realism.reason);

  if (candidate.license === 'CC0') {
    breakdown.license = WEIGHTS.license;
    reasons.push(`+${WEIGHTS.license} CC0`);
  } else if (candidate.license === 'CC-BY') {
    breakdown.license = WEIGHTS.license * 0.8;
    reasons.push(`+${(WEIGHTS.license * 0.8).toFixed(1)} CC-BY (attribution required)`);
  } else if (candidate.license === 'commercial') {
    breakdown.license = WEIGHTS.license;
    reasons.push(`+${WEIGHTS.license} commercial`);
  }

  if (candidate.price === 0) {
    breakdown.free = WEIGHTS.free;
    reasons.push(`+${WEIGHTS.free} free`);
  }

  if (candidate.hasMaterials) {
    breakdown.materials = WEIGHTS.materials;
    reasons.push(`+${WEIGHTS.materials} materials`);
  }

  // Render quality comes from the image the reviewer can see, never from metadata.
  if (imageVerdict === 'valid:studio') {
    breakdown.renderQuality = WEIGHTS.renderQuality;
    reasons.push(`+${WEIGHTS.renderQuality} studio render (from the preview image)`);
  } else {
    breakdown.renderQuality = WEIGHTS.renderQuality * 0.5;
    reasons.push(
      `+${(WEIGHTS.renderQuality * 0.5).toFixed(1)} clean render (from the preview image)`,
    );
  }

  breakdown.generationMatch = generation.points;
  reasons.push(generation.reason);

  const raw = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
  const total = Math.round((raw / WEIGHT_TOTAL) * 100);

  return {
    total,
    raw: Math.round(raw * 10) / 10,
    breakdown,
    reasons,
    rejected: false,
    rejectionReason: null,
  };
}

export function rankCandidates(
  candidates: ModelCandidate[],
  subject?: Subject,
  currentYear = 2026,
): { candidate: ModelCandidate; score: Score }[] {
  return candidates
    .map((candidate) => ({ candidate, score: scoreCandidate(candidate, currentYear, subject) }))
    .sort((a, b) => {
      if (b.score.total !== a.score.total) return b.score.total - a.score.total;
      return (b.candidate.likeCount ?? 0) - (a.candidate.likeCount ?? 0);
    });
}

function main(argv: string[]): number {
  const index = argv.indexOf('--in');
  const file = index >= 0 ? argv[index + 1] : '';
  if (!file) {
    console.error('usage: compare-models.ts --in <all-candidates.json>');
    return 2;
  }
  const record = JSON.parse(readFileSync(file, 'utf8')) as CandidateFile;
  const ranked = rankCandidates(record.candidates, { brand: record.brand, model: record.model });
  console.log(
    `${record.brand} ${record.model}: ${ranked.length} candidates (weights ${WEIGHT_TOTAL} -> 100)`,
  );
  for (const { candidate, score } of ranked.slice(0, 10)) {
    const verdict = score.rejected ? `REJECTED ${score.rejectionReason}` : `score ${score.total}`;
    console.log(
      `  ${candidate.title.slice(0, 44).padEnd(46)} ${candidate.license.padEnd(11)} ${verdict}`,
    );
  }
  return 0;
}

if (process.argv[1] && process.argv[1].endsWith('compare-models.ts')) {
  process.exit(main(process.argv.slice(2)));
}
