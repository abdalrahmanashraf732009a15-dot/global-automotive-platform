import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { buildPlan, classifyRisks, RANGE } from './production-migrate-plan.mjs';

// The planner is the files-only half of extending production-migrate past
// 0053/0054. These tests pin the real 0055-0073 chain and prove the planner
// refuses the shapes that would make a manual production dispatch unsafe:
// a gap or duplicate in the range, a register that disagrees with the
// files, an empty down section, and SQL the --single-transaction runner
// cannot execute.

const migrationsDir = new URL('../../packages/db/migrations/', import.meta.url);
const realFiles = readdirSync(migrationsDir).sort();
const realRegister = readFileSync(
  new URL('../../docs/migrations-numbering.md', import.meta.url),
  'utf8',
);
const realPlan = () =>
  buildPlan({
    files: realFiles,
    readFile: (file) => readFileSync(new URL(file, migrationsDir), 'utf8'),
    register: realRegister,
  });

test('the real 0055-0073 chain plans contiguously with fingerprints', () => {
  const plan = realPlan();
  assert.equal(plan.length, RANGE.to - RANGE.from + 1);
  assert.deepEqual(
    plan.map((s) => s.number),
    Array.from({ length: plan.length }, (_, i) => String(RANGE.from + i).padStart(4, '0')),
  );
  for (const step of plan) assert.match(step.sha256, /^[0-9a-f]{64}$/);
  assert.equal(new Set(plan.map((s) => s.sha256)).size, plan.length, 'fingerprints are distinct');
});

test('known production risks are flagged, not hidden', () => {
  const byNumber = new Map(realPlan().map((s) => [s.number, s]));
  // 0061 marks the 9,521 transferred fitment claims: an UPDATE in production.
  assert.ok(byNumber.get('0061').applyRisks.includes('updates-rows'));
  // 0057 rebuilds identity keys: unique indexes can fail on live duplicates.
  assert.ok(byNumber.get('0057').applyRisks.includes('unique-index'));
  // Rolling 0058 back drops the marketplace tables it created.
  assert.ok(byNumber.get('0058').rollbackRisks.includes('drops-table'));
  // 0067 (dimensions official check): two NOT VALID check constraints and
  // a view on the way up — no row updates, no unique index, no scan; the
  // fingerprint is pinned so an edited file cannot ride this plan.
  const m67 = byNumber.get('0067');
  assert.equal(m67.file, '0067_dimensions_resolution_official_check.sql');
  assert.equal(m67.sha256, 'ff04211deeefa318b9f069dcf09787d58a0d757ead7694924c09cfad973f8fab');
  assert.ok(m67.applyRisks.includes('check-constraint'));
  assert.ok(m67.applyRisks.includes('not-valid-constraint'));
  assert.ok(!m67.applyRisks.includes('updates-rows'));
  assert.ok(!m67.applyRisks.includes('unique-index'));
  for (const risk of ['drops-column', 'drops-constraint', 'drops-view']) {
    assert.ok(m67.rollbackRisks.includes(risk), `0067 rollback flags ${risk}`);
  }
  // Its down section refuses while official-check evidence exists, so a
  // rollback after real records land is blocked, not a silent data loss.
  const sql67 = readFileSync(new URL(m67.file, migrationsDir), 'utf8');
  assert.match(sql67, /0067 rollback refused: field_provenance carries official-check evidence/);
  // 0069 replaces search_catalog only; no row is rewritten on apply.
  const m69 = byNumber.get('0069');
  assert.equal(m69.file, '0069_search_rejected_gate.sql');
  assert.ok(m69.applyRisks.includes('replaces-function'));
  assert.ok(!m69.applyRisks.includes('updates-rows'));
  // 0070 replaces search_catalog only; no row is rewritten on apply.
  const m70 = byNumber.get('0070');
  assert.equal(m70.file, '0070_search_active_brand_gate.sql');
  assert.ok(m70.applyRisks.includes('replaces-function'));
  assert.ok(!m70.applyRisks.includes('updates-rows'));
  // 0071 adds fitment creator/source attribution columns only.
  const m71 = byNumber.get('0071');
  assert.equal(m71.file, '0071_fitment_creator_attribution.sql');
  assert.ok(!m71.applyRisks.includes('updates-rows'));
  assert.ok(m71.rollbackRisks.includes('drops-column'));
  // 0072 replaces the dimensions view only; no row is rewritten.
  const m72 = byNumber.get('0072');
  assert.equal(m72.file, '0072_dimensions_single_category.sql');
  assert.ok(!m72.applyRisks.includes('updates-rows'));
  // 0073 replaces fn_approve_verified only; no row is rewritten on apply.
  const m73 = byNumber.get('0073');
  assert.equal(m73.file, '0073_approve_verified_pending_only.sql');
  assert.ok(m73.applyRisks.includes('replaces-function'));
  // The UPDATE lives inside the function body; the classifier flags it.
  assert.ok(m73.applyRisks.includes('updates-rows'));
  // No migration in the range may drop a table on the way up.
  for (const step of byNumber.values()) {
    assert.ok(!step.applyRisks.includes('drops-table'), `${step.number} drops a table on apply`);
    assert.ok(!step.applyRisks.includes('deletes-rows'), `${step.number} deletes rows on apply`);
    assert.ok(!step.applyRisks.includes('truncates'), `${step.number} truncates on apply`);
  }
});

// Synthetic fixtures: a minimal valid range, mutated one fault at a time.
function fixture(mutate = () => {}) {
  const files = [];
  const contents = new Map();
  const rows = [];
  for (let n = RANGE.from; n <= RANGE.to; n += 1) {
    const number = String(n).padStart(4, '0');
    const file = `${number}_fixture.sql`;
    files.push(file);
    contents.set(
      file,
      '-- Up Migration\nCREATE TABLE t (id int);\n-- Down Migration\nDROP TABLE t;\n',
    );
    rows.push(`| ${number} | fixture | fixture | in use on this branch (\`${file}\`) |`);
  }
  const fx = { files, contents, register: rows.join('\n') };
  mutate(fx);
  return () =>
    buildPlan({ files: fx.files, readFile: (f) => fx.contents.get(f), register: fx.register });
}

test('a gap, a duplicate, and a disagreeing register all refuse', () => {
  assert.throws(
    fixture((fx) => fx.files.splice(3, 1)),
    /expected exactly one file, found 0/,
  );
  assert.throws(
    fixture((fx) => fx.files.push('0055_second.sql')),
    /expected exactly one file, found 2/,
  );
  assert.throws(
    fixture((fx) => {
      fx.register = fx.register.replace('0055_fixture.sql', '0055_renamed.sql');
    }),
    /register row must say "in use" and name/,
  );
});

test('an empty down section and runner-incompatible SQL refuse', () => {
  assert.throws(
    fixture((fx) =>
      fx.contents.set(
        '0060_fixture.sql',
        '-- Up Migration\nSELECT 1;\n-- Down Migration\n-- nothing\n',
      ),
    ),
    /down section is empty/,
  );
  assert.throws(
    fixture((fx) =>
      fx.contents.set(
        '0060_fixture.sql',
        '-- Up Migration\nCREATE INDEX CONCURRENTLY i ON t (id);\n-- Down Migration\nDROP INDEX i;\n',
      ),
    ),
    /concurrently/,
  );
  assert.throws(
    fixture((fx) =>
      fx.contents.set(
        '0060_fixture.sql',
        '-- Up Migration\nBEGIN;\nSELECT 1;\nCOMMIT;\n-- Down Migration\nSELECT 1;\n',
      ),
    ),
    /transaction-control/,
  );
  for (const sql of [
    '-- Up Migration\nBEGIN TRANSACTION;\nSELECT 1;\n-- Down Migration\nSELECT 1;\n',
    '-- Up Migration\nSELECT 1; BEGIN; SELECT 2;\n-- Down Migration\nSELECT 1;\n',
    '-- Up Migration\nSTART TRANSACTION;\nSELECT 1;\n-- Down Migration\nSELECT 1;\n',
  ]) {
    assert.throws(
      fixture((fx) => fx.contents.set('0060_fixture.sql', sql)),
      /transaction-control/,
    );
  }
  assert.throws(
    fixture((fx) =>
      fx.contents.set(
        '0060_fixture.sql',
        '-- Up Migration\n-- nothing\n-- Down Migration\nSELECT 1;\n',
      ),
    ),
    /up section is empty/,
  );
});

test('risk classification ignores comments', () => {
  assert.deepEqual(classifyRisks('-- DROP TABLE everything\nCREATE TABLE t (id int);'), []);
  assert.deepEqual(classifyRisks('UPDATE t SET id = 1;'), ['updates-rows']);
});
