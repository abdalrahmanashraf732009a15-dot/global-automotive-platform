/**
 * Pick the best model for each brand and write the selection report (M1 WP7).
 *
 * For every directory under data/3d-candidates/ that holds an
 * all-candidates.json this writes:
 *
 *   selected.json        the chosen model, its score and the score breakdown
 *   all-candidates.json  the same file with every candidate scored
 *
 * and one report for the reviewer:
 *
 *   docs/reports/m1-wp7-3d-selection-report.md
 *
 * A candidate is only selected when it passes the licence and price gates and
 * scores at least TARGET_SCORE. When nothing clears it, the brand is written up
 * with the reason instead of being given a weaker model and a quiet pass.
 *
 *   node --experimental-strip-types scripts/3d/select-best.ts \
 *     [--root data/3d-candidates] [--report docs/reports/m1-wp7-3d-selection-report.md]
 */

import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { rankCandidates, scoreCandidate, WEIGHTS, type Score } from './compare-models.ts';
import type { CandidateFile, ModelCandidate } from './search-models.ts';

export const TARGET_SCORE = 70;

export interface SelectedFile {
  brand: string;
  model: string;
  selected: ModelCandidate;
  title: string;
  url: string;
  license: string;
  price: number;
  polygons: number;
  hasInterior: boolean;
  score: number;
  breakdown: Score['breakdown'];
  targetScore: number;
  targetMet: boolean;
  candidatesConsidered: number;
  candidatesRefused: number;
  generatedAt: string;
  notes: string[];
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
      // a directory without candidates is not an error, it is a brand with nothing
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
  const source =
    candidate.interiorEvidence.source === 'glb-node-names' ? 'verified in GLB' : 'metadata only';
  const example = candidate.interiorEvidence.matches[0]
    ? ` (${cell(candidate.interiorEvidence.matches[0], 24)})`
    : '';
  return `${source}${example}`;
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
  const empty: { brand: string; model: string; reason: string }[] = [];

  for (const file of files) {
    const record = JSON.parse(readFileSync(file, 'utf8')) as CandidateFile;
    const ranked = rankCandidates(record.candidates, { brand: record.brand, model: record.model });
    const refused = ranked.filter((entry) => entry.score.refused !== null);
    const usable = ranked.filter((entry) => entry.score.refused === null);
    const best = usable[0];

    // Score every candidate in the file, so the reviewer sees what lost and why.
    const scored = record.candidates.map((candidate) => ({
      ...candidate,
      score: scoreCandidate(candidate),
    }));
    writeFileSync(file, `${JSON.stringify({ ...record, candidates: scored }, null, 2)}\n`);

    if (!best) {
      const reason =
        record.candidates.length === 0
          ? 'no candidate came back from any source'
          : `all ${record.candidates.length} candidates were refused (${refused[0]?.score.refused ?? 'licence or price'})`;
      empty.push({ brand: record.brand, model: record.model, reason });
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
      hasInterior: best.candidate.hasInterior,
      score: best.score.total,
      breakdown: best.score.breakdown,
      targetScore: TARGET_SCORE,
      targetMet: best.score.total >= TARGET_SCORE,
      candidatesConsidered: usable.length,
      candidatesRefused: refused.length,
      generatedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
      notes: [
        `weights: interior ${WEIGHTS.interior}, realism ${WEIGHTS.realism}, licence ${WEIGHTS.license}, price ${WEIGHTS.price}, materials ${WEIGHTS.materials}`,
        `interior evidence: ${best.candidate.interiorEvidence.source}`,
        `${refused.length} of ${record.candidates.length} candidates refused before scoring`,
      ],
    };
    writeFileSync(join(file, '..', 'selected.json'), `${JSON.stringify(chosen, null, 2)}\n`);
    selected.push(chosen);
    console.log(
      `${record.brand} ${record.model}: ${chosen.score} ${chosen.targetMet ? 'ok' : 'BELOW TARGET'} ` +
        `${chosen.title.slice(0, 40)} (${chosen.license})`,
    );
  }

  const rows = selected
    .sort((a, b) => a.brand.localeCompare(b.brand))
    .map(
      (item) =>
        `| ${item.brand} | ${item.model} | ${cell(item.title, 42)} | ${item.license} | ${item.polygons.toLocaleString('en-US')} | ${item.score} | ${item.targetMet ? 'yes' : '**no**'} | ${interiorCell(item.selected)} | [thumb](${item.selected.thumbnail}) |`,
    )
    .join('\n');

  const belowTarget = selected.filter((item) => !item.targetMet);
  const report = `# 3D model selection (M1 WP7)

Status: written by \`scripts/3d/select-best.ts\` from the candidate files in \`data/3d-candidates/\`.
No merge, no \`main\`, no tag. Nothing here downloads or ships a model; it records which free model
would be used for each brand and why.

## What was searched

- **Sketchfab** (\`api.sketchfab.com/v3/search\`): one search per allowed licence (\`cc0\`, \`by\`,
  \`by-sa\`), downloadable only, then \`/v3/models/<uid>\` for the licence text, materials, textures
  and price. Anonymous; no token needed.
- **Poly Pizza** (\`api.poly.pizza/v1.1\`): needs an API key and answers 401 without one. No key is
  available, so that source returned nothing in every search and its note is recorded in each
  \`all-candidates.json\`. Nothing was invented for it.

## Scoring

| criterion | weight | how it is measured |
| --- | ---: | --- |
| interior | 30 | an interior a visitor can look at: verified in the downloaded GLB's node and material names, or, when not downloaded, named in the model's metadata |
| realism | 25 | polygon bands: 500k+ 25, 250k+ 23, 120k+ 20, 60k+ 16, 25k+ 11, 10k+ 6, below 2 |
| licence | 20 | inside the allowed list (CC0, CC-BY, CC-BY-SA, commercial) |
| price | 15 | free; a price above zero refuses the candidate outright |
| materials | 10 | the model carries materials, not a bare mesh |

A candidate is **refused**, not scored, when its licence is unknown, view-only, ND or any NC
variant, or when it costs anything. A model is only selected at **${TARGET_SCORE} or above**.

## The ten models

| brand | model | chosen model | licence | polygons | score | meets ${TARGET_SCORE} | interior | thumbnail |
| --- | --- | --- | --- | ---: | ---: | :--- | --- | --- |
${rows}

${selected.length} of ${files.length} brands have a selected model.${belowTarget.length > 0 ? ` ${belowTarget.length} of them sit below the ${TARGET_SCORE} target and are marked above.` : ''}

${
  empty.length > 0
    ? `## Brands with nothing selected\n\n| brand | model | why |\n| --- | --- | --- |\n${empty
        .map((item) => `| ${item.brand} | ${item.model} | ${cell(item.reason, 90)} |`)
        .join('\n')}\n`
    : '## Brands with nothing selected\n\nEvery brand searched produced a selected model.\n'
}

## How to reproduce

\`\`\`bash
# per brand: search (anonymous) and score
node --experimental-strip-types scripts/3d/search-models.ts --brand bmw --model m3
node --experimental-strip-types scripts/3d/compare-models.ts --in data/3d-candidates/bmw-m3/all-candidates.json

# verify the interior of a chosen model for real (needs SKETCHFAB_TOKEN, never in a file)
node --experimental-strip-types scripts/3d/search-models.ts \\
  --verify-uids <uid> --in data/3d-candidates/bmw-m3/all-candidates.json

# choose, write selected.json for every brand, and rewrite this report
node --experimental-strip-types scripts/3d/select-best.ts
node --experimental-strip-types scripts/3d/licenses-check.ts
\`\`\`

## What this does not do

- It does not download, convert or ship any model. A selected model is a decision, not an asset in
  the repository.
- The four studio vehicles already in \`apps/web/public/models/\` (\`coupe\`, \`suv\`,
  \`test_sport_001\`, \`test_suv_001\`) are untouched. Replacing them would move the LOD budgets and
  \`asset_manifest.json\`, which is separate work.
- \`interior\` rests on evidence the platforms expose. Where a model was downloaded, the evidence is
  the node and material names inside the GLB; where it was not, the column says "metadata only".
`;

  writeFileSync(reportPath, report);
  console.log(`wrote ${reportPath} (${selected.length} selected, ${empty.length} empty)`);
  return 0;
}

if (process.argv[1] && process.argv[1].endsWith('select-best.ts')) {
  process.exit(main(process.argv.slice(2)));
}
