/**
 * A demo-grade 3D model may never be published (order 015 B.3).
 *
 * The supervisor graded the WP7 selections: Honda Civic Type R 2023 is catalog-grade and
 * may be published; the Lexus RX500h and the Nissan Patrol VTC 2019 are demo-grade and may
 * only appear in an internal demo. `scripts/lint-demo-grade.sh` enforces the same rule in
 * the quality job; this test is the in-suite copy, so a change that skips the shell lint
 * still fails a test.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/3d-publish.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const MODELS = new URL('../src/data/3d/models.json', import.meta.url);
const GRADES = ['catalog-grade', 'demo-grade'];
const USES = ['published', 'internal-demo'];

type Model = {
  brand: string;
  model: string;
  uid: string;
  grade: string;
  use: string;
};

function load(): Model[] {
  const parsed = JSON.parse(readFileSync(MODELS, 'utf8')) as { models?: Model[] };
  return parsed.models ?? [];
}

function violations(models: Model[]): string[] {
  const found: string[] = [];
  for (const model of models) {
    const label = `${model.brand} ${model.model} (${model.uid})`;
    if (!GRADES.includes(model.grade)) found.push(`${label}: unknown grade ${model.grade}`);
    if (!USES.includes(model.use)) found.push(`${label}: unknown use ${model.use}`);
    if (model.grade === 'demo-grade' && model.use === 'published') {
      found.push(`${label}: demo-grade model marked published`);
    }
  }
  return found;
}

test('no demo-grade model is published', () => {
  const models = load();
  assert.ok(models.length > 0, 'models.json lists no models');
  assert.deepEqual(violations(models), []);
});

test('the rule catches a demo-grade model marked published', () => {
  const broken: Model[] = [
    { brand: 'lexus', model: 'rx', uid: 'x', grade: 'demo-grade', use: 'published' },
  ];
  assert.equal(violations(broken).length, 1);
});

test('Honda is catalog-grade and published; Lexus and Nissan are demo-grade', () => {
  const models = load();
  const honda = models.find((m) => m.brand === 'honda');
  const lexus = models.find((m) => m.brand === 'lexus');
  const nissan = models.find((m) => m.brand === 'nissan');
  assert.equal(honda?.grade, 'catalog-grade');
  assert.equal(honda?.use, 'published');
  assert.equal(lexus?.grade, 'demo-grade');
  assert.equal(lexus?.use, 'internal-demo');
  assert.equal(nissan?.grade, 'demo-grade');
  assert.equal(nissan?.use, 'internal-demo');
});
