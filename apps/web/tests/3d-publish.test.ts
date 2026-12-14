/**
 * A published 3D model needs a grade decision on file, and a demo-grade model may never be
 * published (orders 014 and 023 B.3).
 *
 * `scripts/lint-demo-grade.sh` is the CI gate; this test is the in-suite copy with the
 * negative cases, so a change that skips the shell lint still fails a test. The rules:
 * a published model must have a matching record in docs/licenses/3d-decisions.json with the
 * same uid, grade and use; a demo-grade model marked published always fails; an unknown
 * grade or use fails; a decision with no model fails.
 *
 * apps/web/src/data/3d/models.json is a review manifest for this gate, not the publish
 * switch: the studio page does not read it yet.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/3d-publish.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const MODELS = new URL('../src/data/3d/models.json', import.meta.url);
const DECISIONS = new URL('../../../docs/licenses/3d-decisions.json', import.meta.url);
const GRADES = ['catalog-grade', 'demo-grade'];
const USES = ['published', 'internal-demo'];

type Model = {
  brand: string;
  model: string;
  uid: string;
  grade: string;
  use: string;
};

type Decision = {
  uid: string;
  brand: string;
  model: string;
  grade: string;
  use: string;
};

function load<T>(url: URL, key: string): T[] {
  const parsed = JSON.parse(readFileSync(url, 'utf8')) as Record<string, T[] | undefined>;
  return parsed[key] ?? [];
}

function violations(models: Model[], decisions: Decision[]): string[] {
  const found: string[] = [];
  const byUid = new Map(decisions.map((record) => [record.uid, record]));
  for (const model of models) {
    const label = `${model.brand} ${model.model} (${model.uid})`;
    if (!GRADES.includes(model.grade)) found.push(`${label}: unknown grade ${model.grade}`);
    if (!USES.includes(model.use)) found.push(`${label}: unknown use ${model.use}`);
    if (model.grade === 'demo-grade' && model.use === 'published') {
      found.push(`${label}: demo-grade model marked published`);
    }
    if (model.use === 'published' && model.grade !== 'catalog-grade') {
      found.push(`${label}: only a catalog-grade model may be published`);
    }
    const record = byUid.get(model.uid);
    if (!record) {
      found.push(`${label}: no decision record for this uid`);
      continue;
    }
    if (record.grade !== model.grade) found.push(`${label}: grade differs from the decision`);
    if (record.use !== model.use) found.push(`${label}: use differs from the decision`);
  }
  const uids = new Set(models.map((model) => model.uid));
  for (const record of decisions) {
    if (!uids.has(record.uid))
      found.push(`${record.brand} ${record.model}: decision with no model`);
  }
  return found;
}

test('every published model has a matching decision and no demo-grade model ships', () => {
  const models = load<Model>(MODELS, 'models');
  const decisions = load<Decision>(DECISIONS, 'decisions');
  assert.ok(models.length > 0, 'models.json lists no models');
  assert.deepEqual(violations(models, decisions), []);
});

test('the rule catches a demo-grade model marked published', () => {
  const decisions: Decision[] = [
    { uid: 'x', brand: 'lexus', model: 'rx', grade: 'demo-grade', use: 'published' },
  ];
  const models: Model[] = [
    { brand: 'lexus', model: 'rx', uid: 'x', grade: 'demo-grade', use: 'published' },
  ];
  assert.ok(
    violations(models, decisions).some((line) =>
      line.includes('demo-grade model marked published'),
    ),
  );
});

test('the rule catches a published model with no decision record', () => {
  const models: Model[] = [
    { brand: 'honda', model: 'civic', uid: 'y', grade: 'catalog-grade', use: 'published' },
  ];
  assert.ok(violations(models, []).some((line) => line.includes('no decision record')));
});

test('the rule catches a model that disagrees with its decision', () => {
  const models: Model[] = [
    { brand: 'honda', model: 'civic', uid: 'z', grade: 'catalog-grade', use: 'published' },
  ];
  const decisions: Decision[] = [
    { uid: 'z', brand: 'honda', model: 'civic', grade: 'demo-grade', use: 'internal-demo' },
  ];
  const found = violations(models, decisions);
  assert.ok(found.some((line) => line.includes('grade differs from the decision')));
  assert.ok(found.some((line) => line.includes('use differs from the decision')));
});

test('Honda is catalog-grade and published; Lexus and Nissan are demo-grade', () => {
  const models = load<Model>(MODELS, 'models');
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
