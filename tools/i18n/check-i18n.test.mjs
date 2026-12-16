/**
 * The i18n gate's own test, so a broken gate is a red build rather than a silent pass.
 *
 * tools/i18n/check-i18n.mjs proves its rules on built-in fixtures on every run
 * (--self-test). This file adds the two things a fixture cannot: that the gate passes
 * on this repository as it stands, and that it exits non-zero when a message file is
 * out of step — a gate that cannot fail is not a gate.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const GATE = new URL('./check-i18n.mjs', import.meta.url).pathname;
const repoRoot = new URL('../../', import.meta.url).pathname;

function run(args, cwd = repoRoot) {
  return spawnSync(process.execPath, [GATE, ...args], { cwd, encoding: 'utf8' });
}

test('the message files and the components pass the gate as they stand', () => {
  const result = run([]);
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  assert.match(result.stdout, /i18n: ok/);
  assert.match(result.stdout, /identical keys/);
});

test('the gate refuses a key that exists in one language only', () => {
  /* A copy of the repository's messages with one key removed from en.json: the gate
     has to name it rather than pass, and it has to fail with a non-zero exit code. */
  const dir = mkdtempSync(join(tmpdir(), 'i18n-gate-'));
  try {
    for (const locale of ['ar', 'en']) {
      const source = readFileSync(join(repoRoot, 'apps/web/messages', `${locale}.json`), 'utf8');
      writeFileSync(join(dir, `${locale}.json`), source);
    }
    const en = JSON.parse(readFileSync(join(dir, 'en.json'), 'utf8'));
    const firstKey = Object.keys(en.cars)[0];
    delete en.cars[firstKey];
    writeFileSync(join(dir, 'en.json'), JSON.stringify(en, null, 2));

    /* The gate reads apps/web/messages under its working directory, so the copy is
       laid out the same way inside a scratch root, with the component trees empty. */
    const scratch = join(dir, 'repo');
    mkdirSync(join(scratch, 'apps/web/messages'), { recursive: true });
    mkdirSync(join(scratch, 'tools/i18n'), { recursive: true });
    for (const locale of ['ar', 'en']) {
      cpSync(join(dir, `${locale}.json`), join(scratch, `apps/web/messages/${locale}.json`));
    }
    cpSync(
      new URL('./i18n-allowlist.json', import.meta.url).pathname,
      join(scratch, 'tools/i18n/i18n-allowlist.json'),
    );
    const result = run([], scratch);
    assert.equal(result.status, 1, 'a key missing from one language must fail the gate');
    assert.match(result.stderr, new RegExp(`${firstKey}: present in ar.json, missing here`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('the gate proves its own rules before it judges the repository', () => {
  const result = run(['--self-test']);
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  assert.match(result.stdout, /self-test: ok/);
});
