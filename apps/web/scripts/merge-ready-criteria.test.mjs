/* The merge-ready rule, as the reviewer states it, kept as a file the gates can
 * check against.
 *
 * .gate-config/merge-ready-criteria.yaml names the five required checks, the
 * twelve steps the Database job must run, the three known-debt jobs that do not
 * block merge-ready, and the three exceptions that decide a verdict. This test
 * reads that file and fails if any of it is missing, renamed or edited.
 *
 * The reader is strict on purpose: a typo must fail here rather than leave the
 * rule quietly weaker than the one the reviewer approved.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(
  new URL('../../../.gate-config/merge-ready-criteria.yaml', import.meta.url),
);

const SECTIONS = ['required_checks', 'required_database_steps', 'known_debt_jobs', 'exceptions'];

const REQUIRED_CHECKS = [
  'Lint, format, types',
  'Dataset invariants',
  'API tests with coverage gate (80%)',
  'Database (migrations, 156 constraint tests, rollback, seed) in postgres:16 container',
  'docker compose',
];

const REQUIRED_DATABASE_STEPS = [
  'test:db',
  'test:mutations',
  'db:rollback:test',
  'test:license-approval',
  'test:seed',
  'db:migrate:deploy',
  'db:seed',
  'ingestion invariants',
  'licence sweep',
  'backup and restore',
  'db:types',
  'git diff --exit-code',
];

const KNOWN_DEBT_JOBS = [
  'Web build + Storybook',
  'axe WCAG 2.2 and Lighthouse CI',
  'Admin console e2e',
];

const EXCEPTIONS = [
  'The 3 known_debt_jobs are M2 debt. They do not block merge-ready.',
  'Any new red (outside known_debt_jobs) blocks merge-ready.',
  'If a PR touches any of the 3 known_debt_jobs, it is rejected (scope violation).',
];

const EXPECTED = {
  required_checks: REQUIRED_CHECKS,
  required_database_steps: REQUIRED_DATABASE_STEPS,
  known_debt_jobs: KNOWN_DEBT_JOBS,
  exceptions: EXCEPTIONS,
};

function parseCriteria(text) {
  const sections = {};
  let section = null;
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const where = `line ${i + 1}`;
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (/^merge_ready:\s*$/.test(line)) {
      if (section !== null) throw new Error(`${where}: duplicate "merge_ready:" key`);
      section = '';
      continue;
    }
    if (section === null) throw new Error(`${where}: expected "merge_ready:" first`);
    const key = line.match(/^ {2}(\w+):\s*$/);
    if (key) {
      if (!SECTIONS.includes(key[1])) throw new Error(`${where}: unknown section "${key[1]}"`);
      if (key[1] in sections) throw new Error(`${where}: duplicate section "${key[1]}"`);
      sections[key[1]] = [];
      section = key[1];
      continue;
    }
    const item = line.match(/^ {4}- (.*)$/);
    if (item && section) {
      let raw = item[1].trim();
      // The exceptions are written as "- note: \"...\"", one note per line.
      if (section === 'exceptions') {
        const note = raw.match(/^note:\s*(.*)$/);
        if (!note) throw new Error(`${where}: an exception must be written as "- note: \"...\""`);
        raw = note[1].trim();
      } else if (raw.startsWith('note:')) {
        throw new Error(`${where}: "note:" belongs to the exceptions section only`);
      }
      if (!raw.startsWith('"') || !raw.endsWith('"') || raw.length < 2)
        throw new Error(`${where}: an entry must be a double-quoted string`);
      sections[section].push(raw.slice(1, -1));
      continue;
    }
    throw new Error(`${where}: unrecognised line ${JSON.stringify(line)}`);
  }
  if (section === null) throw new Error('no "merge_ready:" key');
  return sections;
}

const criteria = parseCriteria(readFileSync(FILE, 'utf8'));

test('the rule file lists exactly the four sections it defines', () => {
  assert.deepEqual(Object.keys(criteria), SECTIONS);
});

test('the five required checks are named', () => {
  assert.deepEqual(criteria.required_checks, REQUIRED_CHECKS);
});

test('all twelve Database job steps are required', () => {
  assert.deepEqual(criteria.required_database_steps, REQUIRED_DATABASE_STEPS);
});

test('the three known-debt jobs are the ones that do not block', () => {
  assert.deepEqual(criteria.known_debt_jobs, KNOWN_DEBT_JOBS);
});

test('the three exceptions decide the verdict', () => {
  assert.deepEqual(criteria.exceptions, EXCEPTIONS);
});

test('the reader rejects an edited entry', () => {
  const edited = readFileSync(FILE, 'utf8').replace('"docker compose"', '"docker-compose"');
  assert.throws(() => {
    const parsed = parseCriteria(edited);
    assert.deepEqual(parsed.required_checks, REQUIRED_CHECKS);
  });
});
