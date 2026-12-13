/**
 * Score the 3D model candidates (M1 WP7).
 *
 * Five criteria, fixed weights that add up to 100:
 *
 *   interior   30   the car has an interior a visitor can look at
 *   realism    25   polygon count, as the closest thing the platforms expose
 *   licence    20   the licence allows commercial use and modification
 *   price      15   free, because the budget is zero
 *   materials  10   the model carries materials, not a bare mesh
 *
 * A candidate is refused outright, not merely scored low, when its licence is
 * outside the allowed list (unknown and view-only included) or when it costs
 * anything. A refusal never reaches selection.
 *
 *   node --experimental-strip-types scripts/3d/compare-models.ts \
 *     --in data/3d-candidates/bmw-m3/all-candidates.json
 */

import { readFileSync } from 'node:fs';

import { isAllowedLicense, refusalReason } from './licenses-check.ts';
import type { CandidateFile, ModelCandidate } from './search-models.ts';

export const WEIGHTS = {
  interior: 30,
  realism: 25,
  license: 20,
  price: 15,
  materials: 10,
} as const;

export interface ScoreBreakdown {
  interior: number;
  realism: number;
  license: number;
  price: number;
  materials: number;
}

export interface Score {
  total: number;
  breakdown: ScoreBreakdown;
  refused: string | null;
}

/**
 * Polygon bands. A car body under 10k triangles reads as a toy at studio
 * distance, 60k-250k is the usual range for a good free model, and past half a
 * million the extra detail rarely survives the LOD pass.
 */
export function realismPoints(polygons: number): number {
  if (polygons >= 500_000) return 25;
  if (polygons >= 250_000) return 23;
  if (polygons >= 120_000) return 20;
  if (polygons >= 60_000) return 16;
  if (polygons >= 25_000) return 11;
  if (polygons >= 10_000) return 6;
  return 2;
}

export interface Subject {
  brand: string;
  model: string;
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

/**
 * A search for "audi a6" happily returns a Dodge Ram, so the subject is a gate of
 * its own: the brand has to be in the title or the tags, and so does the model.
 */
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

export function scoreCandidate(candidate: ModelCandidate): Score {
  const licenseRefusal = refusalReason(candidate.license);
  if (licenseRefusal) {
    return {
      total: 0,
      breakdown: { interior: 0, realism: 0, license: 0, price: 0, materials: 0 },
      refused: licenseRefusal,
    };
  }
  if (candidate.price > 0) {
    return {
      total: 0,
      breakdown: { interior: 0, realism: 0, license: 0, price: 0, materials: 0 },
      refused: `costs ${candidate.price}: the budget is zero`,
    };
  }
  if (!isAllowedLicense(candidate.license)) {
    return {
      total: 0,
      breakdown: { interior: 0, realism: 0, license: 0, price: 0, materials: 0 },
      refused: `licence ${candidate.license} is not allowed`,
    };
  }

  const breakdown: ScoreBreakdown = {
    interior: candidate.hasInterior ? WEIGHTS.interior : 0,
    realism: realismPoints(candidate.polygons),
    license: WEIGHTS.license,
    price: WEIGHTS.price,
    materials: candidate.hasMaterials ? WEIGHTS.materials : 0,
  };
  const total = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
  return { total, breakdown, refused: null };
}

export function rankCandidates(
  candidates: ModelCandidate[],
  subject?: Subject,
): { candidate: ModelCandidate; score: Score }[] {
  return candidates
    .map((candidate) => {
      const subjectIssue = subject ? subjectRefusal(candidate, subject) : null;
      const score = scoreCandidate(candidate);
      return { candidate, score: subjectIssue ? { ...score, refused: subjectIssue } : score };
    })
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
  console.log(`${record.brand} ${record.model}: ${ranked.length} candidates`);
  for (const { candidate, score } of ranked.slice(0, 10)) {
    const verdict = score.refused ? `refused: ${score.refused}` : `score ${score.total}`;
    console.log(
      `  ${candidate.title.slice(0, 44).padEnd(46)} ${candidate.license.padEnd(11)} ${verdict}`,
    );
  }
  return 0;
}

if (process.argv[1] && process.argv[1].endsWith('compare-models.ts')) {
  process.exit(main(process.argv.slice(2)));
}
