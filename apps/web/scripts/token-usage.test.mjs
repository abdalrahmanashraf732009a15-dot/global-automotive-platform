/**
 * Every design token a file uses is one the system declares.
 *
 * A misspelled or retired token does not fail the build: the browser drops the
 * declaration and the element keeps whatever the cascade gives it, which is how
 * four cards ended up with square corners from `--gap-radius-md`, a step that
 * does not exist. The tokens in packages/ui/src/tokens.css are the only source,
 * so a name that is not declared there is a bug, not a fallback.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.join(here, '..');
const tokensFile = path.join(webRoot, '..', '..', 'packages', 'ui', 'src', 'tokens.css');

const declared = new Set(
  [...readFileSync(tokensFile, 'utf8').matchAll(/^\s*(--[a-z0-9-]+)\s*:/gm)].map((m) => m[1]),
);

function files(dir, exts) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...files(full, exts));
    else if (exts.some((e) => entry.endsWith(e))) out.push(full);
  }
  return out;
}

const sources = [
  path.join(webRoot, 'src', 'app', 'globals.css'),
  ...files(path.join(webRoot, 'src'), ['.tsx', '.ts', '.css']),
];

test('every var(--gap-*) a source file reads is declared in tokens.css', () => {
  assert.ok(declared.size > 50, 'tokens.css should declare the design system');
  const problems = [];
  for (const file of sources) {
    const source = readFileSync(file, 'utf8');
    for (const m of source.matchAll(/var\((--gap-[a-z0-9-]+)/g)) {
      if (!declared.has(m[1])) problems.push(`${path.relative(webRoot, file)}: ${m[1]}`);
    }
  }
  assert.deepEqual([...new Set(problems)], []);
});
