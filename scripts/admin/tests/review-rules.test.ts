/**
 * The review rules, exercised without a database.
 *
 * Every case here is a decision the pass actually makes on the real catalogue: an
 * evidence line that is in its snapshot, one that is not, a row with no source, a row
 * that is already verified, and a child row that names a source of its own. If these
 * rules drift, the audit rows stop meaning what the report says they mean, and this file
 * is where that shows up first.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CONFIDENCE_EVIDENCE_VERIFIED,
  CONFIDENCE_SOURCE_ONLY,
  buildEvidenceIndex,
  confidenceFor,
  planChildReview,
  planModelReview,
  reasonFor,
  type CatalogueInput,
  type ModelRow,
} from '../review-rules.js';

const SNAPSHOT = `
-
Corolla
Toyota Corolla 2026
-`;

function catalogue(): CatalogueInput {
  return {
    sources: new Map([
      [
        'toyota-corolla-eg',
        {
          id: 'toyota-corolla-eg',
          url: 'https://toyota.com.eg/en/models/corolla',
          retrievedAt: '2026-12-16',
          snapshot: 'data/egypt/snapshots/toyota-corolla-eg.txt',
        },
      ],
      [
        'kia-eg',
        {
          id: 'kia-eg',
          url: 'https://www.kia.com.eg/',
          retrievedAt: '2026-12-16',
          snapshot: 'data/egypt/snapshots/kia-eg.txt',
        },
      ],
    ]),
    brands: [
      {
        file: 'data/egypt/models/toyota.json',
        brand: 'Toyota',
        models: [
          {
            name: 'Corolla',
            slug: 'toyota-corolla',
            source_id: 'toyota-corolla-eg',
            evidence: 'Toyota Corolla 2026',
            evidence_kind: 'page_line',
          },
        ],
      },
      {
        file: 'data/egypt/models/kia.json',
        brand: 'Kia',
        models: [
          {
            name: 'Sportage',
            slug: 'kia-sportage',
            source_id: 'kia-eg',
            evidence: 'The Sportage',
            evidence_kind: 'page_heading',
          },
        ],
      },
    ],
  };
}

/** A snapshot reader that answers for one file and is empty for the other. */
function reader(snapshotPath: string | null): string | null {
  if (snapshotPath === 'data/egypt/snapshots/toyota-corolla-eg.txt') return SNAPSHOT;
  return null;
}

test('an evidence line found in its snapshot carries the higher confidence', () => {
  const index = buildEvidenceIndex(catalogue(), reader);
  const corolla = index.bySlug.get('toyota-corolla')!;
  assert.equal(corolla.evidenceInSnapshot, true);
  assert.equal(confidenceFor(corolla), CONFIDENCE_EVIDENCE_VERIFIED);
  assert.equal(index.problems.length, 1, 'the Kia line is not in the snapshot that was read');
});

test('a row whose snapshot could not be read keeps the source-only confidence', () => {
  const index = buildEvidenceIndex(catalogue(), reader);
  const sportage = index.bySlug.get('kia-sportage')!;
  assert.equal(sportage.evidenceInSnapshot, false);
  assert.equal(confidenceFor(sportage), CONFIDENCE_SOURCE_ONLY);
});

test('a row with no source URL is refused rather than approved at a lower number', () => {
  const index = buildEvidenceIndex(catalogue(), reader);
  const sportage = { ...index.bySlug.get('kia-sportage')!, sourceUrl: null };
  assert.equal(confidenceFor(sportage), null);
  assert.equal(confidenceFor({ ...sportage, evidence: '' }), null);
});

test('a model that is already verified is left alone, and one with no source is refused', () => {
  const index = buildEvidenceIndex(catalogue(), reader);
  const rows: ModelRow[] = [
    {
      id: 'a',
      slug: 'toyota-corolla',
      name: 'Corolla',
      verification_status: 'unverified',
      source_id: 'x',
    },
    {
      id: 'b',
      slug: 'kia-sportage',
      name: 'Sportage',
      verification_status: 'verified',
      source_id: 'x',
    },
    {
      id: 'c',
      slug: 'kia-sportage',
      name: 'Sportage',
      verification_status: 'unverified',
      source_id: null,
    },
    {
      id: 'd',
      slug: 'seed-demo-car',
      name: 'Demo',
      verification_status: 'unverified',
      source_id: 'x',
    },
  ];
  const plan = planModelReview(rows, index);
  assert.equal(plan.targets.length, 1);
  assert.equal(plan.targets[0]!.id, 'a');
  assert.deepEqual(plan.alreadyVerified, ['kia-sportage']);
  assert.deepEqual(
    plan.refused.map((refusal) => refusal.why),
    ['the model row names no source', 'not one of the catalogue models'],
  );
  // every row in, every row out: nothing is silently dropped.
  assert.equal(
    plan.targets.length + plan.alreadyVerified.length + plan.refused.length,
    rows.length,
  );
});

test('the reason is the evidence itself, not a verdict', () => {
  const index = buildEvidenceIndex(catalogue(), reader);
  const reason = reasonFor(index.bySlug.get('toyota-corolla')!);
  assert.match(reason, /Toyota Corolla/);
  assert.match(reason, /Toyota Corolla 2026/);
  assert.match(reason, /https:\/\/toyota\.com\.eg\/en\/models\/corolla/);
  assert.match(reason, /2026-12-16/);
});

test('a child row is approved only when it names its own source', () => {
  const index = buildEvidenceIndex(catalogue(), reader);
  const plan = planChildReview(
    'vehicle_configurations',
    [
      {
        id: 'c1',
        model_slug: 'toyota-corolla',
        verification_status: 'unverified',
        source_url: 'https://toyota.com.eg/p',
      },
      {
        id: 'c2',
        model_slug: 'toyota-corolla',
        verification_status: 'unverified',
        source_url: null,
      },
      { id: 'c3', model_slug: 'toyota-corolla', verification_status: 'verified', source_url: null },
    ],
    index,
  );
  assert.equal(plan.targets.length, 1);
  assert.equal(plan.targets[0]!.confidence, CONFIDENCE_SOURCE_ONLY);
  assert.match(plan.targets[0]!.reason, /Toyota Corolla/);
  assert.deepEqual(plan.alreadyVerified, ['vehicle_configurations:c3']);
  assert.deepEqual(plan.refused, [
    { label: 'vehicle_configurations:c2', why: 'the row names no source' },
  ]);
});
