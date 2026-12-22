/**
 * Pick the best model for each brand and write the selection report (M1 WP7,
 * order 010 §1.3 and §1.4).
 *
 * For every directory under data/3d-candidates/ that holds an
 * all-candidates.json this writes:
 *
 *   selected.json        the chosen model, its freshly recomputed score, and the
 *                        breakdown that produced it (`score_source: recomputed`)
 *   all-candidates.json  every candidate scored, with the rejection reason for
 *                        the ones that did not make it
 *
 * and the report the reviewer reads:
 *
 *   docs/reports/m1-wp7-3d-selection-report.md
 *
 * A brand with nothing that clears the 70/100 minimum gets no selection and is
 * written up in the gap analysis. Nothing is invented to fill the tenth slot.
 *
 *   node --experimental-strip-types scripts/3d/select-best.ts \
 *     [--root data/3d-candidates] [--report docs/reports/m1-wp7-3d-selection-report.md]
 */

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  BRAND_3D_REFUSED,
  rankCandidates,
  scoreCandidate,
  TARGET_SCORE,
  WEIGHTS,
  WEIGHT_TOTAL,
  type Score,
} from './compare-models.ts';
import { detectModelYear, type CandidateFile, type ModelCandidate } from './search-models.ts';

export { TARGET_SCORE };

const CURRENT_YEAR = 2026;

export interface SelectedFile {
  brand: string;
  model: string;
  selected: ModelCandidate;
  title: string;
  url: string;
  license: string;
  price: number;
  polygons: number;
  modelYear?: number;
  hasInterior: boolean;
  isStudioRender: boolean;
  score: number;
  raw: number;
  breakdown: Score['breakdown'];
  reasons: string[];
  scoreSource: 'recomputed';
  selectedAt: string;
  targetScore: number;
  targetMet: boolean;
  candidatesConsidered: number;
  candidatesRejected: number;
  notes: string[];
}

interface ScoredEntry {
  candidate: ModelCandidate;
  score: Score;
}

function listCandidateFiles(root: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(root)) {
    const path = join(root, entry);
    if (!statSync(path).isDirectory()) continue;
    const file = join(path, 'all-candidates.json');
    try {
      statSync(file);
      out.push(file);
    } catch {
      // a directory without candidates is a brand with nothing, not an error
    }
  }
  return out.sort();
}

function cell(value: string, max = 60): string {
  const flat = value.replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

function interiorCell(candidate: ModelCandidate): string {
  if (!candidate.hasInterior) return 'no evidence';
  return candidate.interiorEvidence.source === 'glb-node-names'
    ? 'yes (verified in GLB)'
    : 'yes (metadata)';
}

export function main(argv: string[]): number {
  let root = 'data/3d-candidates';
  let reportPath = 'docs/reports/m1-wp7-3d-selection-report.md';
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--root') {
      root = argv[i + 1];
      i += 1;
    } else if (argv[i] === '--report') {
      reportPath = argv[i + 1];
      i += 1;
    }
  }

  const files = listCandidateFiles(root);
  if (files.length === 0) {
    console.error(`select-best: no all-candidates.json under ${root}`);
    return 1;
  }

  const selected: SelectedFile[] = [];
  const gaps: { brand: string; model: string; reason: string }[] = [];
  const rejectedRows: { brand: string; title: string; reason: string; thumbnail: string }[] = [];
  const belowRows: {
    brand: string;
    title: string;
    score: number;
    reason: string;
    thumbnail: string;
  }[] = [];

  for (const file of files) {
    const stored = JSON.parse(readFileSync(file, 'utf8')) as CandidateFile;
    // The model year is derived again here from the title and tags, so a cached
    // value can never carry a stale generation score into a selection.
    const record: CandidateFile = {
      ...stored,
      candidates: stored.candidates.map((candidate) => {
        const detected = detectModelYear(candidate.title, candidate.tags ?? [], CURRENT_YEAR);
        return { ...candidate, modelYear: detected.year, modelYearSource: detected.source };
      }),
    };
    const subject = { brand: record.brand, model: record.model };
    const ranked: ScoredEntry[] = rankCandidates(record.candidates, subject, CURRENT_YEAR);

    // Write every candidate back with its score and its rejection reason.
    const scored = record.candidates.map((candidate) => {
      const score = scoreCandidate(candidate, CURRENT_YEAR, subject);
      return {
        ...candidate,
        score: score.total,
        scoreRaw: score.raw,
        scoreBreakdown: score.breakdown,
        scoreReasons: score.reasons,
        rejected: score.rejected,
        rejectionReason: score.rejectionReason,
      };
    });
    writeFileSync(
      file,
      `${JSON.stringify({ ...record, scoredAt: new Date().toISOString(), candidates: scored }, null, 2)}\n`,
    );

    const rejected = ranked.filter((entry) => entry.score.rejected);
    // Every rejected candidate is recorded, not the first three: the reviewer counts
    // them, so a truncated list would be a false number.
    for (const entry of rejected) {
      rejectedRows.push({
        brand: record.brand,
        title: entry.candidate.title,
        reason: entry.score.rejectionReason ?? 'rejected',
        thumbnail: `evidence/wp7/thumbs/${entry.candidate.uid}.jpg`,
      });
    }

    // Candidates that pass every gate but do not reach the minimum score sit in their
    // own table, so "rejected" never swallows "scored below 70".
    for (const entry of ranked) {
      if (entry.score.rejected || entry.score.total >= TARGET_SCORE) continue;
      belowRows.push({
        brand: record.brand,
        title: entry.candidate.title,
        score: entry.score.total,
        reason: entry.score.reasons.join(', '),
        thumbnail: `evidence/wp7/thumbs/${entry.candidate.uid}.jpg`,
      });
    }

    writeFileSync(
      join(file, '..', 'rejected.json'),
      `${JSON.stringify(
        {
          brand: record.brand,
          model: record.model,
          scoredAt: new Date().toISOString(),
          rejected: rejected.map((entry) => ({
            uid: entry.candidate.uid,
            title: entry.candidate.title,
            author: entry.candidate.author,
            license: entry.candidate.license,
            score: entry.score.total,
            reason: entry.score.rejectionReason,
            thumbnail: `docs/reports/evidence/wp7/thumbs/${entry.candidate.uid}.jpg`,
          })),
          below70: ranked
            .filter((entry) => !entry.score.rejected && entry.score.total < TARGET_SCORE)
            .map((entry) => ({
              uid: entry.candidate.uid,
              title: entry.candidate.title,
              author: entry.candidate.author,
              license: entry.candidate.license,
              score: entry.score.total,
              reasons: entry.score.reasons,
              thumbnail: `docs/reports/evidence/wp7/thumbs/${entry.candidate.uid}.jpg`,
            })),
        },
        null,
        2,
      )}\n`,
    );

    const usable = ranked.filter((entry) => !entry.score.rejected);
    const best = usable[0];

    if (!best) {
      // A selection from an earlier round must not survive as if it were current.
      try {
        unlinkSync(join(file, '..', 'selected.json'));
      } catch {
        /* nothing to remove */
      }
      const reason = BRAND_3D_REFUSED[record.brand]
        ? BRAND_3D_REFUSED[record.brand]
        : record.candidates.length === 0
          ? 'no candidate came back from any source'
          : `all ${record.candidates.length} candidates were rejected (${rejected[0]?.score.rejectionReason ?? 'licence, price or quality'})`;
      gaps.push({ brand: record.brand, model: record.model, reason });
      continue;
    }

    if (best.score.total < TARGET_SCORE) {
      try {
        unlinkSync(join(file, '..', 'selected.json'));
      } catch {
        /* nothing to remove */
      }
      gaps.push({
        brand: record.brand,
        model: record.model,
        reason: `best candidate scores ${best.score.total}, below the ${TARGET_SCORE} minimum (${best.candidate.title})`,
      });
      rejectedRows.push({
        brand: record.brand,
        title: best.candidate.title,
        reason: `score ${best.score.total} < ${TARGET_SCORE} minimum`,
        thumbnail: `evidence/wp7/thumbs/${best.candidate.uid}.jpg`,
      });
      continue;
    }

    const chosen: SelectedFile = {
      brand: record.brand,
      model: record.model,
      selected: best.candidate,
      title: best.candidate.title,
      url: best.candidate.url,
      license: best.candidate.license,
      price: best.candidate.price,
      polygons: best.candidate.polygons,
      modelYear: best.candidate.modelYear,
      hasInterior: best.candidate.hasInterior,
      isStudioRender: best.candidate.isStudioRender,
      score: best.score.total,
      raw: best.score.raw,
      breakdown: best.score.breakdown,
      reasons: best.score.reasons,
      scoreSource: 'recomputed',
      selectedAt: new Date().toISOString(),
      targetScore: TARGET_SCORE,
      targetMet: best.score.total >= TARGET_SCORE,
      candidatesConsidered: usable.length,
      candidatesRejected: rejected.length,
      notes: [
        `weights: interior ${WEIGHTS.interior}, realism ${WEIGHTS.realism}, licence ${WEIGHTS.license}, free ${WEIGHTS.free}, materials ${WEIGHTS.materials}, render quality ${WEIGHTS.renderQuality}, generation ${WEIGHTS.generationMatch} (${WEIGHT_TOTAL} -> 100)`,
        `interior evidence: ${best.candidate.interiorEvidence.source}`,
        `render quality: ${best.candidate.thumbnailCheck?.verdict ?? 'no image check'} (${best.candidate.thumbnailCheck?.notes ?? 'not checked'})`,
        `preview image: docs/reports/evidence/wp7/thumbs/${best.candidate.uid}.jpg`,
        `${rejected.length} of ${record.candidates.length} candidates rejected before scoring`,
      ],
    };
    writeFileSync(join(file, '..', 'selected.json'), `${JSON.stringify(chosen, null, 2)}\n`);
    selected.push(chosen);
    console.log(
      `${record.brand} ${record.model}: ${chosen.score} ${chosen.title.slice(0, 40)} (${chosen.license}, ${chosen.modelYear ?? 'year unknown'})`,
    );
  }

  selected.sort((a, b) => a.brand.localeCompare(b.brand));

  const acceptedRows = selected
    .map(
      (item) =>
        `| ${item.brand} | ${cell(item.title, 40)} | ${item.modelYear ?? 'unknown'} | ${item.score} | ${interiorCell(item.selected)} | ${item.license} | ![${item.brand}](evidence/wp7/thumbs/${item.selected.uid}.jpg) |`,
    )
    .join('\n');

  const rejectedTable = rejectedRows
    .map(
      (row) =>
        `| ${row.brand} | ${cell(row.title, 40)} | ${cell(row.reason, 70)} | [thumb](${row.thumbnail}) |`,
    )
    .join('\n');

  const gapRows = gaps
    .map((gap) => `| ${gap.brand} | ${gap.model} | ${cell(gap.reason, 90)} |`)
    .join('\n');

  const criteria = `| Criterion | Weight | How it is measured |
| --- | ---: | --- |
| Interior | ${WEIGHTS.interior} | an interior a visitor can look at: only when the downloaded GLB itself carries interior node or material names; a metadata claim scores nothing |
| Realism (polygons) | ${WEIGHTS.realism} | over 100k full, over 50k 70%, over 20k 40% |
| Licence | ${WEIGHTS.license} | CC0 full, CC-BY 80% (attribution required), commercial full; NC, ND, SA, unknown and view-only are rejected |
| Free | ${WEIGHTS.free} | zero price; a price above zero rejects the candidate |
| Materials | ${WEIGHTS.materials} | the model carries materials |
| Render quality | ${WEIGHTS.renderQuality} | a studio render full, a clean render half, a watermark or a damaged mesh rejects |
| Generation match | ${WEIGHTS.generationMatch} | a stated model year: 5 years or newer full, 5-10 years half, older than 10 years rejects, a year that only appears in a tag scores nothing |
| **Total** | **${WEIGHT_TOTAL}** | the minimum is **${TARGET_SCORE}/100** (order 011 §1) |`;

  const report = `# M1 WP7 — 3D Selection Report (v2)

Status: written by \`scripts/3d/select-best.ts\` from the candidate files in \`data/3d-candidates/\`.
No merge, no \`main\`, no tag. Nothing here downloads, converts or ships a model; it records which
free model would be used for each brand and why.

## Selection Criteria

${criteria}

## Results

### Accepted (${selected.length} models)

| Brand | Model | Year | Score | Interior | Licence | Thumbnail |
| --- | --- | ---: | ---: | --- | --- | --- |
${acceptedRows || '| — | — | — | — | — | — | — |'}

### Rejected (${rejectedRows.length} recorded, with reasons)

| Brand | Model | Reason | Thumbnail |
| --- | --- | --- | --- |
${rejectedTable || '| — | — | — | — |'}

Every candidate, accepted or rejected, carries its score and its \`rejectionReason\` in
\`data/3d-candidates/<brand>-<model>/all-candidates.json\`.

## Gap Analysis

- Target: **9 models from the 9 brands in the database** (BMW, Audi, Toyota, Honda, Nissan, Hyundai, Kia, Chevrolet, Lexus). Mercedes-Benz was excluded by order 056; decision 064 (18 Dec 2026) lifted that block, so a Mercedes model is judged by the same gates as any other and carries its credit.
- Accepted: **${selected.length}**
- Brands with nothing selected: **${gaps.length}**

${gapRows ? `| Brand | Model | Why nothing was selected |\n| --- | --- | --- |\n${gapRows}\n` : 'Every brand searched produced a selection.\n'}

Where the free ecosystem does not have a model that clears the licence, quality and generation
gates, the gap is recorded here rather than filled with something weaker. Filling it needs either a
paid commercial model (budget, M2) or a brand licence (the outreach in WP10), and both are M2 debt.
The M2 expansion brands are Mazda, Subaru and Volvo.

## What was searched

- **Sketchfab** (\`api.sketchfab.com/v3/search\`): one search per allowed licence (\`cc0\`, \`by\`,
  \`by-sa\`), downloadable only, then \`/v3/models/<uid>\` for the licence text, materials, textures
  and price. Anonymous; no token needed.
- **Poly Pizza**: needs \`POLY_PIZZA_API_KEY\` and answers 401 without one. No key is available, so
  the source returns nothing and says so in every \`all-candidates.json\`.
- **TurboSquid** and **CGTrader**: searched for registration only. Their APIs need a partner key and
  OAuth credentials, and the order keeps selection on the free sources, so both return an empty list
  with a note. A paid candidate would be kept and recorded as \`rejected - price: $X\`.

## How the quality signals are detected

- \`hasWatermark\`: a known stock or preview source in the title, tags, description or author
  (HUMSTER3D, 3DSKY, 3DDD, Evermotion, CGTrader, TurboSquid, DesireFX, and similar).
- \`hasMeshDefects\`: a car shown snow-covered, damaged, rusted or wrecked in the metadata, or a
  structural defect in the downloaded GLB (a primitive without positions, normals, UVs or indices).
- \`isStudioRender\`: a metadata heuristic: materials present, four or more textures, no watermark,
  and the wording of a rendered asset (studio, showroom, render, cycles, corona, vray, pbr). No OCR
  and no pixel analysis, because both would mean a new dependency; the report says "clean, not
  studio" where the heuristic does not fire.
- \`modelYear\`: the newest year the title, tags or description mention.

## Reproduction

\`\`\`bash
node --experimental-strip-types scripts/3d/search-models.ts --brand bmw --model 3-series --query "bmw 3 series 2023"
node --experimental-strip-types scripts/3d/compare-models.ts --in data/3d-candidates/bmw-3-series/all-candidates.json
# verify an interior and the mesh for real (needs SKETCHFAB_TOKEN, never in a file)
node --experimental-strip-types scripts/3d/search-models.ts --verify-uids <uid> --in data/3d-candidates/bmw-3-series/all-candidates.json
node --experimental-strip-types scripts/3d/select-best.ts
node --experimental-strip-types scripts/3d/licenses-check.ts
\`\`\`

## What this does not do

- It does not download, convert or ship any model.
- The four studio vehicles in \`apps/web/public/models/\` (\`coupe\`, \`suv\`, \`test_sport_001\`,
  \`test_suv_001\`) are untouched. Replacing them would move the LOD budgets and
  \`asset_manifest.json\`, which is separate work.
`;

  writeFileSync(reportPath, report);
  console.log(`wrote ${reportPath} (${selected.length} accepted, ${gaps.length} gaps)`);
  return 0;
}

if (process.argv[1] && process.argv[1].endsWith('select-best.ts')) {
  process.exit(main(process.argv.slice(2)));
}
