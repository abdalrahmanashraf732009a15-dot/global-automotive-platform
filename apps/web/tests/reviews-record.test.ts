/**
 * The review record's two judgements (order 068 §1, 18 Dec 2026).
 *
 * The gate reads `stock` and `realistic` out of the review itself, so the record has to carry
 * them: this test keeps the data honest independently of the gate. A review may say
 * 'not-recorded' - the three on file predate the rule and say so - but it may not invent a
 * value outside the vocabulary, and it may not quietly gain a judgement nobody made.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/reviews-record.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const FILE = new URL('../../../data/models/reviews.json', import.meta.url);
const doc = JSON.parse(readFileSync(FILE, 'utf8')) as {
  note: string;
  reviews: Record<string, Record<string, unknown>>;
};

const STOCK = new Set(['stock', 'modified', 'not-recorded']);
const REALISTIC = new Set(['realistic', 'toy', 'scale-model', 'print', 'not-recorded']);

const entries = Object.entries(doc.reviews);

test('every review records the stock and realistic judgements', () => {
  assert.ok(entries.length > 0, 'the record must hold at least one review');
  for (const [sha, review] of entries) {
    assert.ok('stock' in review, `${sha.slice(0, 8)}: no stock judgement recorded`);
    assert.ok('realistic' in review, `${sha.slice(0, 8)}: no realistic judgement recorded`);
    assert.ok(STOCK.has(String(review.stock)), `${sha.slice(0, 8)}: unknown stock value`);
    assert.ok(REALISTIC.has(String(review.realistic)), `${sha.slice(0, 8)}: unknown realism value`);
  }
});

test('a review that records no judgement says why in its own note', () => {
  for (const [sha, review] of entries) {
    if (review.stock === 'not-recorded' || review.realistic === 'not-recorded') {
      assert.match(
        String(review.note ?? ''),
        /order 068|before order 068/,
        `${sha.slice(0, 8)}: an unrecorded judgement must say it predates the rule`,
      );
    }
  }
});

test('the file explains the two fields, so a reader does not have to guess', () => {
  assert.match(doc.note, /stock/);
  assert.match(doc.note, /realistic/);
  assert.match(doc.note, /Order 068/);
});
