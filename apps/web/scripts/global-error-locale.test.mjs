/**
 * The global error boundary speaks the visitor's language.
 *
 * It sits above the locale provider, so nothing supplies it a locale: it has to
 * read the one the URL already carries. It used to hard-code `lang="ar"
 * dir="rtl"`, which told an English visitor their document was Arabic and made a
 * screen reader read English copy with an Arabic voice. These tests hold it to
 * the path: Arabic paths give an Arabic, right-to-left document, English paths
 * give an English, left-to-right one, and anything unrecognised (and the server
 * render) falls back to English, the site's default locale.
 *
 * The page is a .tsx client component, which node cannot import directly even
 * with type stripping, so esbuild turns it into plain ESM once, in a scratch
 * file inside the app so its `react` imports resolve to the app's own copy. The
 * tests then read the very component the app ships.
 *
 * Run with: node --test scripts/global-error-locale.test.mjs
 */
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { transform } from 'esbuild';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const appDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourcePath = path.join(appDir, 'src', 'app', 'global-error.tsx');
const scratchPath = path.join(appDir, 'node_modules', '.global-error-locale.test.mjs');

const { code } = await transform(readFileSync(sourcePath, 'utf8'), {
  loader: 'tsx',
  format: 'esm',
  jsx: 'automatic',
  target: 'node22',
});
mkdirSync(path.dirname(scratchPath), { recursive: true });
writeFileSync(scratchPath, code);

const {
  default: GlobalError,
  copyFor,
  directionFor,
  localeFromPathname,
} = await import(scratchPath);
rmSync(scratchPath, { force: true });

function render() {
  return renderToStaticMarkup(
    createElement(GlobalError, {
      error: Object.assign(new Error('boom'), { digest: 'digest-1' }),
      reset: () => {},
    }),
  );
}

test('/ar/cars gives an Arabic, right-to-left document', () => {
  assert.equal(localeFromPathname('/ar/cars'), 'ar');
  assert.equal(directionFor('ar'), 'rtl');
  assert.equal(copyFor('ar').title, 'حدث خطأ غير متوقع');
  assert.equal(copyFor('ar').home, 'العودة إلى الرئيسية');
});

test('/en/cars gives an English, left-to-right document', () => {
  assert.equal(localeFromPathname('/en/cars'), 'en');
  assert.equal(directionFor('en'), 'ltr');
  assert.equal(copyFor('en').title, 'Something went wrong');
  assert.equal(copyFor('en').home, 'Back to home');
});

test('an unrecognised path, a missing path and the server render all give English', () => {
  for (const pathname of ['/cars', '/', '/arena/cars', '/EN/cars', '', null, undefined]) {
    assert.equal(localeFromPathname(pathname), 'en', `pathname ${JSON.stringify(pathname)}`);
  }

  const html = render();
  assert.match(html, /<html lang="en" dir="ltr">/);
  assert.match(html, /Something went wrong/);
  assert.match(html, /Try again/);
  assert.match(html, /href="\/en"/);
  assert.match(html, /Back to home/);
  assert.match(html, /ref: digest-1/);
});

test('the two locales are the site default plus Arabic, and nothing else', () => {
  assert.equal(localeFromPathname('/ar'), 'ar');
  assert.equal(localeFromPathname('/en'), 'en');
  assert.equal(localeFromPathname('/ar/cars/12'), 'ar');
  assert.equal(localeFromPathname('/en/studio'), 'en');
});

test('the document declares no language of its own outside the visitor locale', () => {
  const source = readFileSync(sourcePath, 'utf8');
  assert.doesNotMatch(source, /lang="ar"/);
  assert.doesNotMatch(source, /dir="rtl"/);
  assert.match(source, /lang=\{locale\}/);
  assert.match(source, /dir=\{dir\}/);
});
