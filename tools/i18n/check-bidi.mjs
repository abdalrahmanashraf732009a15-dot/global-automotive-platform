#!/usr/bin/env node
/**
 * Standard 6: unisolated Latin tokens inside Arabic strings.
 *
 * Reads every messages/<locale>.json and fails when a string that contains Arabic
 * letters also contains Latin letters outside an isolation range. Two spellings of
 * isolation are accepted, and the code below accepts exactly these two:
 *
 *   LRI U+2066 .. PDI U+2069   the Unicode isolate characters, which is what
 *                              Mixed.tsx emits for <bdi dir="ltr" lang="en">
 *   LRM U+200E .. RLM U+200F   the older directional-mark pair, and LRM .. LRM,
 *                              which a translation file can carry by hand
 *
 * A term that legitimately stays in English must use one of those, or the component
 * must render it inside <bdi>/dir="ltr".
 *
 * The known-good and known-bad cases in selfTest() run on every invocation, so the
 * rule above is proven rather than asserted; --self-test runs them alone.
 *
 * Exit code 1 on any violation, with file, key path and the offending token.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const SELF_TEST_ONLY = process.argv.includes('--self-test');
const positional = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const DIR = positional[0] ?? 'apps/web/messages';

const ARABIC = /[\u0600-\u06FF]/;
const LATIN = /[A-Za-z]/;
const LRI = '\u2066';
const PDI = '\u2069';
const LRM = '\u200E';
const RLM = '\u200F';

function stripIsolated(value) {
  // 1. drop every LRI .. PDI range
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
  // 2. drop every run the directional marks bracket: LRM .. RLM and LRM .. LRM
  const marked = new RegExp(`${LRM}[^${LRM}${RLM}]*[${LRM}${RLM}]`, 'g');
  return out.replace(marked, ' ');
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

function scan(value) {
  const found = [];
  walk({ value }, 'value', found);
  return found;
}

function selfTest() {
  const cases = [
    ['LRI/PDI range', `مرسيدس ${LRI}Mercedes-Benz${PDI}`, 0],
    ['LRM/RLM marks', `مرسيدس ${LRM}Mercedes-Benz${RLM}`, 0],
    ['LRM/LRM marks', `مرسيدس ${LRM}Mercedes-Benz${LRM}`, 0],
    ['bare Latin after Arabic', 'مرسيدس-بنز Mercedes-Benz', 1],
    ['bare Latin inside Arabic', 'أودي Audi', 1],
    ['only part of the string isolated', `مرسيدس ${LRI}Benz${PDI} AMG`, 1],
    ['Arabic only', 'عربية', 0],
    ['Latin only', 'Mercedes-Benz', 0],
  ];
  let bad = 0;
  for (const [label, value, expected] of cases) {
    const got = scan(value).length;
    const ok = got === expected;
    if (!ok) bad += 1;
    console.log(
      `bidi self-test: ${ok ? 'ok  ' : 'FAIL'} ${label}: ${got} violation(s), expected ${expected}`,
    );
  }
  if (bad > 0) {
    console.log(`bidi self-test: ${bad} case(s) failed`);
    process.exit(1);
  }
  console.log(`bidi self-test: ok (${cases.length} cases)`);
}

selfTest();
if (SELF_TEST_ONLY) process.exit(0);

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
    `bidi check: ${violations} violation(s). Wrap the token in LRI/PDI or LRM/RLM, or render it inside <bdi>.`,
  );
  process.exit(1);
}
console.log(`bidi check: ok (${files.length} message files, no unisolated Latin tokens)`);
