// Key parity, plural completeness and dead keys: the three things about the message
// files a machine can settle without judging anybody's prose.
//
// Why this exists. The two files were the same shape by luck, not by rule: nothing
// failed if a key was added to ar.json alone, if a plural key lost a category, or if a
// whole namespace stopped being referenced and stayed behind as dead weight. A missing
// key in production does not throw - next-intl prints the key path where the sentence
// should be - so it has to be caught here.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const MESSAGES = fileURLToPath(new URL('../messages/', import.meta.url));
const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const LOCALES = ['ar', 'en'];

/** Arabic has six plural categories, English selects two of the same six. */
const CATEGORIES = ['zero', 'one', 'two', 'few', 'many', 'other'];

const load = (locale) => JSON.parse(readFileSync(join(MESSAGES, `${locale}.json`), 'utf8'));

/** Every leaf, as path -> 'string' | 'array', plus the plural objects kept whole. */
function leaves(node, path = '', out = {}) {
  for (const [key, value] of Object.entries(node)) {
    const here = path ? `${path}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const keys = Object.keys(value);
      if (keys.length > 0 && keys.every((k) => CATEGORIES.includes(k))) {
        out[here] = { plural: value };
      } else {
        leaves(value, here, out);
      }
    } else {
      out[here] = { value };
    }
  }
  return out;
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

test('ar.json and en.json carry the same keys, in the same shapes', () => {
  const ar = leaves(load('ar'));
  const en = leaves(load('en'));
  const onlyAr = Object.keys(ar).filter((k) => !(k in en));
  const onlyEn = Object.keys(en).filter((k) => !(k in ar));
  assert.deepEqual(
    onlyAr,
    [],
    `keys present in ar.json and missing from en.json: ${onlyAr.join(', ')}`,
  );
  assert.deepEqual(
    onlyEn,
    [],
    `keys present in en.json and missing from ar.json: ${onlyEn.join(', ')}`,
  );
  for (const key of Object.keys(ar)) {
    const a = ar[key];
    const e = en[key];
    assert.equal(
      Boolean(a.plural),
      Boolean(e.plural),
      `${key} is a plural object in one locale and a plain string in the other`,
    );
    if (a.plural) {
      assert.deepEqual(
        Object.keys(a.plural).sort(),
        Object.keys(e.plural).sort(),
        `${key} carries different plural categories per locale`,
      );
    }
  }
});

test('no message is an empty string, and no string is left as its own key path', () => {
  for (const locale of LOCALES) {
    for (const [key, entry] of Object.entries(leaves(load(locale)))) {
      if (!entry.value || Array.isArray(entry.value)) continue;
      assert.notEqual(entry.value.trim(), '', `${locale}.json: ${key} is empty`);
      assert.notEqual(
        entry.value.trim(),
        key,
        `${locale}.json: ${key} still holds its own key path`,
      );
    }
  }
});

test('every plural message carries all six categories, and {count} never sits in a plain string', () => {
  for (const locale of LOCALES) {
    for (const [key, entry] of Object.entries(leaves(load(locale)))) {
      if (entry.plural) {
        assert.deepEqual(
          Object.keys(entry.plural).sort(),
          [...CATEGORIES].sort(),
          `${locale}.json: ${key} does not carry all six categories`,
        );
        for (const category of CATEGORIES) {
          assert.equal(
            typeof entry.plural[category],
            'string',
            `${locale}.json: ${key}.${category} is not a string`,
          );
        }
      } else if (typeof entry.value === 'string') {
        assert.ok(
          !entry.value.includes('{count}'),
          `${locale}.json: ${key} interpolates {count} but is a plain string, so the number cannot agree with the noun`,
        );
      }
    }
  }
});

test('the runtime picks the six categories the messages ship', () => {
  // The numbers the catalogue can actually show: an empty list, one car, two, a few,
  // a dozen, a full page, and a list longer than a hundred.
  const cases = [
    [0, 'zero'],
    [1, 'one'],
    [2, 'two'],
    [3, 'few'],
    [10, 'few'],
    [11, 'many'],
    [99, 'many'],
    [100, 'other'],
    [102, 'other'],
  ];
  const rules = new Intl.PluralRules('ar');
  for (const [count, expected] of cases) {
    assert.equal(
      rules.select(count),
      expected,
      `Arabic plural category for ${count} is not ${expected}`,
    );
  }
  assert.equal(new Intl.PluralRules('en').select(1), 'one');
  assert.equal(new Intl.PluralRules('en').select(0), 'other');
});

test('no namespace is left behind unreferenced', () => {
  const source = walk(SRC)
    .filter((file) => file.endsWith('.ts') || file.endsWith('.tsx'))
    .map((file) => readFileSync(file, 'utf8'))
    .join('\n');
  const referenced = new Set();
  for (const match of source.matchAll(
    /(?:getTranslations|useTranslations)\(\s*['"]([\w.]+)['"]/g,
  )) {
    referenced.add(match[1].split('.')[0]);
  }
  // A namespace can be live in two ways: a component asks next-intl for it, or a file
  // reads it straight out of the messages JSON. The locale layout does the second one
  // for `brand` and `home` in generateMetadata (the page title and description), and a
  // scan that only looked for translations calls would have called those keys dead and
  // broken the build when they were removed.
  /* Two namespaces ship with no reader: `nav` and `footer`. They came with the
     approved design and are reserved for it. The owner's rule is that removing
     something the approved design carries is never a silent improvement, so they
     stay until he says otherwise, listed here with the reason rather than deleted. */
  const RESERVED = new Set(['nav', 'footer']);
  const shipped = new Set(Object.keys(load('ar')));
  const dead = [...shipped].filter(
    (namespace) =>
      !RESERVED.has(namespace) &&
      !referenced.has(namespace) &&
      !new RegExp(`\\bm\\.${namespace}\\b`).test(source),
  );
  assert.deepEqual(
    dead,
    [],
    `these top-level namespaces are shipped but no component asks for them: ${dead.join(', ')}`,
  );
});
