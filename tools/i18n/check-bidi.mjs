#!/usr/bin/env node
/**
 * Standard 6: unisolated Latin tokens inside Arabic strings.
 *
 * Reads every messages/<locale>.json and fails when a string that contains Arabic
 * letters also contains Latin letters outside an isolation range (LRI U+2066 .. PDI
 * U+2069, or LRM U+200E / RLM U+200F boundaries). A term that legitimately stays in
 * English must be wrapped, or the component must render it inside <bdi>/dir="ltr".
 *
 * Exit code 1 on any violation, with file, key path and the offending token.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const DIR = process.argv[2] ?? 'apps/web/messages';
const ARABIC = /[\u0600-\u06FF]/;
const LATIN = /[A-Za-z]/;
const LRI = '\u2066';
const PDI = '\u2069';

function stripIsolated(value) {
  let out = '';
  let depth = 0;
  for (const ch of value) {
    if (ch === LRI) {
      depth += 1;
      continue;
    }
    if (ch === PDI && depth > 0) {
      depth -= 1;
      continue;
    }
    if (depth === 0) out += ch;
  }
  return out;
}

function walk(node, path, out) {
  if (typeof node === 'string') {
    if (ARABIC.test(node) && LATIN.test(stripIsolated(node))) {
      const token = (stripIsolated(node).match(/[A-Za-z][A-Za-z0-9 .x\/-]*/) ?? [''])[0].trim();
      out.push({ path, token, value: node });
    }
    return;
  }
  if (Array.isArray(node)) {
    node.forEach((v, i) => walk(v, `${path}[${i}]`, out));
    return;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) walk(v, path ? `${path}.${k}` : k, out);
  }
}

let files = [];
try {
  files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
} catch {
  console.log(`bidi check: no messages directory at ${DIR}`);
  process.exit(0);
}

let violations = 0;
for (const file of files) {
  const json = JSON.parse(readFileSync(join(DIR, file), 'utf8'));
  const found = [];
  walk(json, '', found);
  for (const f of found) {
    violations += 1;
    console.log(`${file}: ${f.path}: unisolated Latin token "${f.token}" in an Arabic string`);
  }
}

if (violations > 0) {
  console.log(
    `bidi check: ${violations} violation(s). Wrap the token in LRI/PDI or render it inside <bdi>.`,
  );
  process.exit(1);
}
console.log(`bidi check: ok (${files.length} message files, no unisolated Latin tokens)`);
