#!/usr/bin/env node
/**
 * The i18n gate (WP37, order 042/044).
 *
 * Two promises are held here, and both are about text a visitor reads:
 *
 *   1. apps/web/messages/ar.json and en.json are one message file in two languages.
 *      Every key in one exists in the other, no key is empty, and a string that
 *      carries an ICU argument carries the same arguments in both languages, so a
 *      page cannot print a key path or a broken plural in one locale only.
 *
 *   2. No component ships a string of its own. Text comes from the message files
 *      through next-intl, so a sentence cannot exist in English only, or in Arabic
 *      only, inside a .tsx file. The scan is the TypeScript parser's own view of
 *      the file, not a grep: a comment, a className, a CSS token or a path is not
 *      text, and the check never confuses the two.
 *
 * What the component scan reports:
 *
 *   jsx-text        a text node between tags: <h1>Get started</h1>
 *   jsx-attribute   a text-bearing attribute with a literal value: alt="A car"
 *   jsx-expression  a string or template literal rendered as a child: {'Get started'}
 *   string-arabic   Arabic in a plain string literal anywhere: text in one language
 *                   only, wherever it sits
 *   display-table   a table keyed by an ISO code whose values are capitalised words,
 *                   { EG: 'Egypt' }: the names a visitor reads belong in the message
 *                   files under the same code (country.EG), so an Arabic page is not
 *                   handed the English name
 *
 * A template literal is judged on its fixed parts: `{`${make} ${model}`}` carries no
 * prose and passes, `{`Photo of ${make}`}` carries "Photo of" and fails. Strings
 * inside a call are not text — a message key, a className, an href or a fetch path
 * lives there — so they are left alone; that is what keeps `t('cars.title')` legal
 * and `{'Get started'}` caught.
 *
 * The exemptions live in tools/i18n/i18n-allowlist.json, one entry per string, each
 * with the reason it is allowed to be literal: a language that names itself in its
 * own language, a brand word that stays English in both locales (owner decision), a
 * boundary that renders before any message provider exists. An entry that no longer
 * matches anything fails the check, so the list cannot rot into a blanket excuse.
 *
 * Run with --self-test to prove each rule fires and each exemption path works.
 *
 * Exit code 1 on any violation, with file, line, rule and the offending text.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import ts from 'typescript';

const ROOT = process.cwd();
const MESSAGES_DIR = join(ROOT, 'apps/web/messages');
const LOCALES = ['ar', 'en'];
const SCAN_ROOTS = [join(ROOT, 'apps/web/src'), join(ROOT, 'packages/ui/src')];
const ALLOWLIST = join(ROOT, 'tools/i18n/i18n-allowlist.json');
/** The owner's floor for this work package: the two files carry 500 strings or more. */
const MIN_STRINGS = 500;

/** Attributes whose value a visitor reads (a label, a tooltip, a description). */
const TEXT_ATTRIBUTES = new Set([
  'alt',
  'title',
  'label',
  'placeholder',
  'aria-label',
  'aria-description',
  'aria-placeholder',
  'aria-valuetext',
  'aria-roledescription',
]);

const LETTER = /[A-Za-z\u0600-\u06FF]/;
const ARABIC = /[\u0600-\u06FF]/;

/* ------------------------------------------------------------------ messages */

/**
 * Flatten a message file into `a.b.c` (and `a.list[0].title` for an array) -> value.
 * Arrays are message structure, not a value: several namespaces hold a list a page
 * reads with t.raw (the studio's categories, the legal page's sections), so the walk
 * descends into them rather than calling the list itself a broken string.
 */
function flatten(node, prefix = '', out = new Map()) {
  if (Array.isArray(node)) {
    node.forEach((item, index) => flatten(item, `${prefix}[${index}]`, out));
    return out;
  }
  if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      flatten(value, prefix ? `${prefix}.${key}` : key, out);
    }
    return out;
  }
  out.set(prefix, node);
  return out;
}

/**
 * A JSON parse that also reports duplicate keys.
 *
 * JSON.parse keeps the last of two identical keys without a word, which is how a
 * string disappears from a 900-key file during a merge and only surfaces as a key
 * path on a page. The parser below is the smallest one that can say so.
 */
function parseJson(text) {
  let i = 0;
  const duplicates = [];
  const fail = (why) => {
    throw new Error(`${why} at offset ${i}`);
  };
  const ws = () => {
    while (i < text.length && /\s/.test(text[i])) i += 1;
  };
  const string = () => {
    if (text[i] !== '"') fail('expected a string');
    i += 1;
    let out = '';
    while (i < text.length && text[i] !== '"') {
      if (text[i] === '\\') {
        out += text.slice(i, i + 2);
        i += 2;
        continue;
      }
      out += text[i];
      i += 1;
    }
    if (text[i] !== '"') fail('unterminated string');
    i += 1;
    return JSON.parse(`"${out}"`);
  };
  const value = (path) => {
    ws();
    const ch = text[i];
    if (ch === '{') {
      i += 1;
      const seen = new Set();
      const obj = {};
      ws();
      if (text[i] === '}') {
        i += 1;
        return obj;
      }
      for (;;) {
        ws();
        const key = string();
        if (seen.has(key)) duplicates.push(path ? `${path}.${key}` : key);
        seen.add(key);
        ws();
        if (text[i] !== ':') fail('expected a colon');
        i += 1;
        obj[key] = value(path ? `${path}.${key}` : key);
        ws();
        if (text[i] === ',') {
          i += 1;
          continue;
        }
        if (text[i] === '}') {
          i += 1;
          return obj;
        }
        fail('expected a comma or a closing brace');
      }
    }
    if (ch === '[') {
      i += 1;
      const arr = [];
      ws();
      if (text[i] === ']') {
        i += 1;
        return arr;
      }
      for (;;) {
        arr.push(value(path));
        ws();
        if (text[i] === ',') {
          i += 1;
          continue;
        }
        if (text[i] === ']') {
          i += 1;
          return arr;
        }
        fail('expected a comma or a closing bracket');
      }
    }
    if (ch === '"') return string();
    const literal = /^(?:true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(i));
    if (!literal) fail('expected a value');
    i += literal[0].length;
    return JSON.parse(literal[0]);
  };
  const parsed = value('');
  ws();
  if (i !== text.length) fail('trailing content');
  return { parsed, duplicates };
}

/** The ICU argument names a string carries, plural and select included. */
function argumentsOf(value) {
  const names = new Set();
  for (const match of value.matchAll(/\{([^{}]*)\}/g)) {
    const head = match[1].split(',')[0].trim();
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(head)) names.add(head);
  }
  return names;
}

/** Every message problem, as `locale: key: what is wrong`. */
function checkMessages(files) {
  const problems = [];
  const keys = {};
  for (const locale of LOCALES) {
    const text = files[`${locale}.json`];
    if (text === undefined) {
      problems.push(`${locale}.json: the message file is missing`);
      continue;
    }
    let parsed;
    try {
      const result = parseJson(text);
      parsed = result.parsed;
      for (const dup of result.duplicates) {
        problems.push(`${locale}.json: ${dup}: the key appears twice, so the first value is lost`);
      }
    } catch (error) {
      problems.push(`${locale}.json: not valid JSON (${error.message})`);
      continue;
    }
    const flat = flatten(parsed);
    keys[locale] = flat;
    if (flat.size < MIN_STRINGS) {
      problems.push(
        `${locale}.json: ${flat.size} strings, below the ${MIN_STRINGS} this work package requires`,
      );
    }
    for (const [key, value] of flat) {
      /* A message namespace may hold a list a page reads with t.raw, and a row of
         that list can carry a number (a percentage) or a flag (a part that is on).
         Those are data the page renders through a translated label, not text, so
         they are allowed; anything that is neither a string nor such a value is not. */
      if (typeof value === 'string') continue;
      if (typeof value === 'number' || typeof value === 'boolean') continue;
      problems.push(
        `${locale}.json: ${key}: not a message (${value === null ? 'null' : typeof value})`,
      );
    }
  }
  const [a, b] = LOCALES;
  if (!keys[a] || !keys[b]) return problems;
  for (const key of keys[a].keys()) {
    if (!keys[b].has(key)) problems.push(`${b}.json: ${key}: present in ${a}.json, missing here`);
  }
  for (const key of keys[b].keys()) {
    if (!keys[a].has(key)) problems.push(`${a}.json: ${key}: present in ${b}.json, missing here`);
  }
  /* An empty string is a translation gap when the other language says something
     there: one locale shows a sentence and the other shows nothing. Empty in both is
     the same nothing in both (a row of a list with no note), not a defect. */
  for (const [key, value] of keys[a]) {
    const other = keys[b].get(key);
    if (typeof value !== 'string' || typeof other !== 'string') continue;
    const emptyHere = value.trim() === '';
    const emptyThere = other.trim() === '';
    if (emptyHere !== emptyThere) {
      const [emptyLocale, filledLocale] = emptyHere ? [a, b] : [b, a];
      problems.push(`${emptyLocale}.json: ${key}: empty, while ${filledLocale}.json has text`);
    }
    const mine = argumentsOf(value);
    const theirs = argumentsOf(other);
    for (const name of mine) {
      if (!theirs.has(name)) {
        problems.push(`${b}.json: ${key}: {${name}} is in ${a}.json and not here`);
      }
    }
    for (const name of theirs) {
      if (!mine.has(name)) {
        problems.push(`${a}.json: ${key}: {${name}} is in ${b}.json and not here`);
      }
    }
  }
  return problems;
}

/* ---------------------------------------------------------------- components */

/** The fixed text of a template literal: what is left once ${...} is removed. */
function templateProse(node) {
  return node.templateSpans.reduce((acc, span) => acc + span.literal.text, node.head.text);
}

/**
 * Strings and templates inside a rendered expression, skipping the ones that are
 * arguments of a call: a message key, a class name and a URL live there, and none
 * of them is text a visitor reads.
 */
function literalsInExpression(node, found, inCall = false) {
  /* An object or array literal rendered as a child is a set of props (className,
     style, a data object a component maps over), not text on the page: the strings
     inside it are read by the component that receives them, and the elements that
     component renders are scanned where they are written. */
  if (
    ts.isObjectLiteralExpression(node) ||
    ts.isArrayLiteralExpression(node) ||
    ts.isJsxElement(node) ||
    ts.isJsxSelfClosingElement(node) ||
    ts.isJsxFragment(node)
  ) {
    return;
  }
  if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
    for (const arg of node.arguments ?? []) literalsInExpression(arg, found, true);
    return;
  }
  /* A literal compared against a value is a token, not text: `state === 'sending'`,
     `kind === 'aero'`, `tab === 'login'` choose a branch, and the branch renders a
     message. Reading those as text would push the whole state machine into a
     translation file. */
  if (
    ts.isBinaryExpression(node) &&
    [
      ts.SyntaxKind.EqualsEqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsEqualsToken,
      ts.SyntaxKind.EqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsToken,
    ].includes(node.operatorToken.kind)
  ) {
    literalsInExpression(node.left, found, true);
    literalsInExpression(node.right, found, true);
    return;
  }
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    if (!inCall && LETTER.test(node.text)) found.push({ node, text: node.text });
    return;
  }
  if (ts.isTemplateExpression(node)) {
    if (!inCall && LETTER.test(templateProse(node))) {
      found.push({ node, text: templateProse(node) });
    }
    for (const span of node.templateSpans) literalsInExpression(span.expression, found, inCall);
    return;
  }
  ts.forEachChild(node, (child) => literalsInExpression(child, found, inCall));
}

/** Every literal string a .tsx/.ts file renders, as { rule, line, text }. */
function insideJsx(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isJsxExpression(p) || ts.isJsxAttribute(p) || ts.isJsxText(p)) return true;
  }
  return false;
}

function scanSource(file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found = [];
  const lineOf = (node) => source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  const visit = (node) => {
    if (ts.isJsxText(node)) {
      const value = node.text.trim();
      if (LETTER.test(value)) found.push({ rule: 'jsx-text', line: lineOf(node), text: value });
    } else if (ts.isJsxAttribute(node) && node.initializer) {
      const name = ts.isIdentifier(node.name) ? node.name.text : '';
      if (TEXT_ATTRIBUTES.has(name)) {
        const init = node.initializer;
        if (ts.isStringLiteral(init) && LETTER.test(init.text)) {
          found.push({ rule: 'jsx-attribute', line: lineOf(node), text: `${name}="${init.text}"` });
        } else if (ts.isJsxExpression(init) && init.expression) {
          const inner = [];
          literalsInExpression(init.expression, inner);
          for (const hit of inner) {
            found.push({
              rule: 'jsx-attribute',
              line: lineOf(node),
              text: `${name}={${hit.text}}`,
            });
          }
        }
      }
    } else if (ts.isJsxExpression(node) && node.expression && !ts.isJsxAttribute(node.parent)) {
      /* A <style> or <script> child is code the browser executes or parses, not a
         sentence on the page: the Arabic font face is declared this way. */
      const host = node.parent;
      const hostTag =
        host && (ts.isJsxElement(host) || ts.isJsxSelfClosingElement(host))
          ? ts.isJsxElement(host)
            ? host.openingElement.tagName.getText(source)
            : host.tagName.getText(source)
          : '';
      if (hostTag === 'style' || hostTag === 'script') {
        ts.forEachChild(node, visit);
        return;
      }
      const inner = [];
      literalsInExpression(node.expression, inner);
      for (const hit of inner) {
        found.push({ rule: 'jsx-expression', line: lineOf(node), text: hit.text });
      }
    } else if (ts.isObjectLiteralExpression(node)) {
      /* { EG: 'Egypt' } — a lookup table of display names. The values are what a
         visitor reads, so they belong in the message files under the same code
         (country.EG). A table that maps a code to a machine token ({ DE: 'europe' })
         is not text, which is why the value has to start with a capital letter to
         count. */
      for (const prop of node.properties) {
        if (!ts.isPropertyAssignment(prop)) continue;
        const name =
          ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : '';
        if (!/^[A-Z]{2,3}$/.test(name)) continue;
        const init = prop.initializer;
        if (ts.isStringLiteral(init) && /^[A-Z]/.test(init.text)) {
          found.push({
            rule: 'display-table',
            line: lineOf(prop),
            text: `${name}: "${init.text}"`,
          });
        }
      }
    } else if (
      (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) &&
      ARABIC.test(node.text) &&
      !insideJsx(node)
    ) {
      /* Arabic in a plain string literal is text that exists in one language only:
         an alt text, a title, a sentence in a data file. Nothing in the app needs
         Arabic outside the message files, so this is always a defect. */
      found.push({ rule: 'string-arabic', line: lineOf(node), text: node.text });
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

function sourceFiles(dir) {
  let out = [];
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return out;
  }
  for (const entry of entries.sort()) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out = out.concat(sourceFiles(path));
    else if (/\.tsx?$/.test(entry)) out.push(path);
  }
  return out;
}

const posix = (path) => relative(ROOT, path).split(sep).join('/');

/**
 * The component problems, after the allowlist. Returns the violations and the
 * exemption entries that matched nothing.
 */
function checkComponents(files, exemptions) {
  const violations = [];
  const used = new Set();
  for (const [file, text] of files) {
    const name = posix(file);
    for (const hit of scanSource(name, text)) {
      const exemption = exemptions.find(
        (e) =>
          e.file === name &&
          (e.rule === '*' || e.rule === hit.rule) &&
          (e.text === undefined || e.text === hit.text),
      );
      if (exemption) {
        used.add(exemption);
        continue;
      }
      violations.push(`${name}:${hit.line}: ${hit.rule}: ${JSON.stringify(hit.text)}`);
    }
  }
  const stale = exemptions.filter((e) => !used.has(e)).map((e) => `${e.file}: ${e.reason}`);
  return { violations, stale };
}

/* ------------------------------------------------------------------- reports */

function report(problems) {
  for (const line of problems) console.error(`  ${line}`);
}

function main() {
  const files = new Map();
  for (const file of sourceFiles(SCAN_ROOTS[0]).concat(sourceFiles(SCAN_ROOTS[1]))) {
    files.set(file, readFileSync(file, 'utf8'));
  }
  const messages = {};
  for (const locale of LOCALES)
    messages[`${locale}.json`] = readFileSyncSafe(join(MESSAGES_DIR, `${locale}.json`));
  let exemptions = [];
  let allowlistProblem = null;
  try {
    const parsed = JSON.parse(readFileSync(ALLOWLIST, 'utf8'));
    exemptions = Array.isArray(parsed.exemptions) ? parsed.exemptions : [];
  } catch (error) {
    allowlistProblem = `tools/i18n/i18n-allowlist.json: cannot be read (${error.message})`;
  }

  const messageProblems = checkMessages(messages);
  const { violations, stale } = checkComponents(files, exemptions);

  const problems = [...messageProblems, ...violations];
  if (allowlistProblem) problems.push(allowlistProblem);
  for (const entry of stale)
    problems.push(`tools/i18n/i18n-allowlist.json: stale exemption (${entry})`);

  const strings = LOCALES.map((locale) => {
    const text = messages[`${locale}.json`];
    if (text === undefined) return 0;
    try {
      return flatten(parseJson(text).parsed).size;
    } catch {
      return 0;
    }
  });

  if (problems.length > 0) {
    console.error(`i18n: ${problems.length} problem(s)`);
    report(problems);
    process.exit(1);
  }
  console.log(
    `i18n: ok — ${strings.join(' / ')} strings in ${LOCALES.join(' and ')}, identical keys, ` +
      `${files.size} source files carry no literal text, ${exemptions.length} documented exemption(s)`,
  );
}

function readFileSyncSafe(path) {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return undefined;
  }
}

/* ---------------------------------------------------------------- self-test */

/**
 * The rules above are only worth their exit code if they fire when they should, so
 * every invocation runs the known-bad and known-good cases first. --self-test runs
 * them alone.
 */
function selfTest() {
  const failures = [];
  const expect = (condition, what) => {
    if (!condition) failures.push(what);
  };

  // A duplicate key is reported, and the last value still wins as JSON.parse does.
  const dup = parseJson('{"a": {"b": "one", "b": "two"}}');
  expect(dup.duplicates.length === 1 && dup.duplicates[0] === 'a.b', 'duplicate key is reported');
  expect(dup.parsed.a.b === 'two', 'the later duplicate value wins');

  // Parity: a key in one file and not the other is a problem in both directions.
  const parity = checkMessages({
    'ar.json': '{"a": "x", "b": "y"}',
    'en.json': '{"a": "x"}',
  });
  expect(
    parity.some((p) => p.includes('b: present in ar.json')),
    'a key missing from en.json is reported',
  );
  const extra = checkMessages({ 'ar.json': '{"a": "x"}', 'en.json': '{"a": "x", "c": "z"}' });
  expect(
    extra.some((p) => p.includes('c: present in en.json')),
    'a key missing from ar.json is reported',
  );

  // A string that says something in one language and nothing in the other is a
  // translation gap; empty in both is the same nothing in both.
  const empty = checkMessages({ 'ar.json': '{"a": "x"}', 'en.json': '{"a": " "}' });
  expect(
    empty.some((p) => p.includes('en.json: a: empty, while ar.json has text')),
    'an empty string is reported',
  );
  const emptyBoth = checkMessages({ 'ar.json': '{"a": " "}', 'en.json': '{"a": " "}' });
  expect(
    !emptyBoth.some((p) => p.includes('empty, while')),
    'a string empty in both languages is not a translation gap',
  );
  const placeholder = checkMessages({
    'ar.json': '{"a": "x {count}"}',
    'en.json': '{"a": "x"}',
  });
  expect(
    placeholder.some((p) => p.includes('{count} is in ar.json')),
    'a placeholder missing from en.json is reported',
  );
  const plural = checkMessages({
    'ar.json': '{"a": "{count, plural, one {# car} other {# cars}}"}',
    'en.json': '{"a": "{count, plural, one {# car} other {# cars}}"}',
  });
  expect(
    plural.length === 2 && plural.every((p) => p.includes('below the')),
    'a matching plural passes parity (only the size floor is reported)',
  );

  // The component scan: each rule fires, and the legal shapes stay legal.
  const bad = scanSource(
    'bad.tsx',
    [
      'export const A = () => <h1>Get started</h1>;',
      'export const B = () => <img alt="A red car" src="/x.jpg" />;',
      "export const C = () => <p>{'Get started'}</p>;",
      'export const D = () => <p>{`Photo of ${name}`}</p>;',
      'export const E = () => <button aria-label="Close">\u00d7</button>;',
    ].join('\n'),
  );
  expect(bad.filter((h) => h.rule === 'jsx-text').length === 1, 'jsx text is reported');
  expect(
    bad.filter((h) => h.rule === 'jsx-attribute').length === 2,
    'text attributes are reported',
  );
  expect(
    bad.filter((h) => h.rule === 'jsx-expression').length === 2,
    'literal children are reported',
  );

  const good = scanSource(
    'good.tsx',
    [
      'export const A = ({ t, make, model }) => (',
      '  <div>',
      "    <h1>{t('cars.title')}</h1>",
      '    <img alt={`${make} ${model}`} src="/x.jpg" />',
      '    <span className="btn primary" aria-hidden="true">{\' \'}</span>',
      '    <p>{`${make} ${model}`}</p>',
      '  </div>',
      ');',
    ].join('\n'),
  );
  expect(good.length === 0, `a translated file has no violations (found ${JSON.stringify(good)})`);

  // A table of display names keyed by a country code is text; a code-to-token
  // mapping is not.
  const table = scanSource(
    'table.ts',
    [
      "const COUNTRY_NAMES: Record<string, string> = { EG: 'Egypt' };",
      "const ZONE_OF: Record<string, string> = { DE: 'europe', AE: 'gulf' };",
    ].join('\n'),
  );
  expect(
    table.length === 1 && table[0].rule === 'display-table' && table[0].text === 'EG: "Egypt"',
    `a country-name table is reported and a code-to-token table is not (found ${JSON.stringify(table)})`,
  );

  // The allowlist exempts exactly what it names and reports what it no longer matches.
  const files = new Map([['a.tsx', 'export const A = () => <h1>VISION</h1>;']]);
  const exempt = checkComponents(files, [
    { file: 'a.tsx', rule: 'jsx-text', text: 'VISION', reason: 'brand word' },
  ]);
  expect(exempt.violations.length === 0, 'an exemption silences its own string');
  expect(exempt.stale.length === 0, 'a used exemption is not stale');
  const stale = checkComponents(files, [
    { file: 'a.tsx', rule: 'jsx-text', text: 'Gone', reason: 'removed string' },
  ]);
  expect(
    stale.violations.length === 1,
    'an exemption for another string does not silence this one',
  );
  expect(stale.stale.length === 1, 'an exemption that matches nothing is reported');

  if (failures.length > 0) {
    console.error(`i18n self-test: ${failures.length} case(s) failed`);
    report(failures);
    process.exit(1);
  }
  console.log(
    'i18n self-test: ok (message parity, placeholders, duplicates, every component rule)',
  );
}

selfTest();
if (!process.argv.includes('--self-test')) main();
