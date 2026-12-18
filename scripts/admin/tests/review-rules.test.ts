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
          sha256: 'a'.repeat(64),
          lines: 12,
        },
      ],
      [
        'kia-eg',
        {
          id: 'kia-eg',
          url: 'https://www.kia.com.eg/',
          retrievedAt: '2026-12-16',
          sha256: 'b'.repeat(64),
          lines: 40,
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
            evidence_line: 3,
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
            evidence_line: 7,
            evidence_kind: 'page_heading',
          },
        ],
      },
    ],
  };
}

/** The catalogue's page text is not in the tree any more; the tests build provenance instead. */

test('a row with complete provenance carries the source confidence', () => {
  const index = buildEvidenceIndex(catalogue());
  const corolla = index.bySlug.get('toyota-corolla')!;
  assert.equal(corolla.evidenceLine, 3);
  assert.equal(confidenceFor(corolla), CONFIDENCE_SOURCE_ONLY);
  assert.equal(index.problems.length, 0);
});

test('a row whose line is past the end of its page is a problem, and is not approved', () => {
  const input = catalogue();
  input.brands[0]!.models[0]!.evidence_line = 99;
  const index = buildEvidenceIndex(input);
  assert.equal(index.problems.length, 1);
  assert.match(index.problems[0]!, /past the end of toyota-corolla-eg/);
  assert.equal(confidenceFor(index.bySlug.get('toyota-corolla')!), null);
});

test('a source with no sha256 is a problem', () => {
  const input = catalogue();
  input.sources.get('kia-eg')!.sha256 = null;
  const index = buildEvidenceIndex(input);
  assert.match(index.problems.join(' '), /carries no sha256/);
  assert.equal(confidenceFor(index.bySlug.get('kia-sportage')!), null);
});

test('a row with no source URL is refused rather than approved at a lower number', () => {
  const index = buildEvidenceIndex(catalogue());
  const sportage = { ...index.bySlug.get('kia-sportage')!, sourceUrl: null };
  assert.equal(confidenceFor(sportage), null);
  assert.equal(confidenceFor({ ...sportage, sourceUrl: 'https://x', evidenceLine: 0 }), null);
});

test('a model that is already verified is left alone, and one with no source is refused', () => {
  const index = buildEvidenceIndex(catalogue());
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
  const index = buildEvidenceIndex(catalogue());
  const reason = reasonFor(index.bySlug.get('toyota-corolla')!);
  assert.match(reason, /Toyota Corolla/);
  assert.match(reason, /line 3/);
  assert.match(reason, /https:\/\/toyota\.com\.eg\/en\/models\/corolla/);
  assert.match(reason, /2026-12-16/);
});

test('a child row is approved only when it names its own source', () => {
  const index = buildEvidenceIndex(catalogue());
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
