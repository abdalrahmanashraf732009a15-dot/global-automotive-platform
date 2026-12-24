/**
 * A client component must only read a namespace the browser actually receives.
 *
 * NextIntlClientProvider is given a trimmed slice of the messages (see
 * src/i18n/client-messages.ts). A `useTranslations('pages.contact.form')` whose
 * `pages.contact` is not in that slice does not throw a build error and does not fail
 * a page test: it renders the raw key path as the label, in both languages, with the
 * form still working. That is how WP15 shipped a contact form labelled
 * "pages.contact.form.name" on the review build.
 *
 * This test holds the two sides together:
 *   1. every namespace a 'use client' file asks for is reachable from the list;
 *   2. every page namespace in the list exists in both message files (a typo in the
 *      list would otherwise hand the browser an undefined subtree).
 *
 * It reads the list by importing the plain module, and the namespaces by scanning the
 * source, so neither side can drift without the other noticing.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CLIENT_MESSAGE_ROOTS, CLIENT_PAGE_NAMESPACES } from '../src/i18n/client-messages.ts';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const MESSAGES = fileURLToPath(new URL('../messages', import.meta.url));

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full);
  }
  return out;
}

/** [file, namespace] for every useTranslations call in a file marked 'use client'. */
function clientNamespaces() {
  const found = [];
  for (const file of walk(SRC)) {
    const source = readFileSync(file, 'utf8');
    if (!/^\s*['"]use client['"]/m.test(source)) continue;
    for (const m of source.matchAll(/useTranslations\(\s*['"]([^'"]+)['"]/g))
      found.push([file.slice(SRC.length + 1), m[1]]);
  }
  return found;
}

const messages = (locale) => JSON.parse(readFileSync(join(MESSAGES, `${locale}.json`), 'utf8'));

test('every namespace a client component reads is handed to the browser', () => {
  const roots = new Set(CLIENT_MESSAGE_ROOTS);
  const pages = new Set(CLIENT_PAGE_NAMESPACES);
  const missing = [];
  for (const [file, ns] of clientNamespaces()) {
    const [head, second] = ns.split('.');
    if (head === 'pages') {
      if (!pages.has(second)) missing.push(`${file}: ${ns} (pages.${second} is not sent)`);
    } else if (!roots.has(head)) {
      missing.push(`${file}: ${ns} (${head} is not sent)`);
    }
  }
  assert.deepEqual(missing, []);
});

test('every page namespace the browser is sent exists in both message files', () => {
  for (const locale of ['ar', 'en']) {
    const pages = messages(locale).pages ?? {};
    for (const name of CLIENT_PAGE_NAMESPACES)
      assert.ok(
        pages[name] && typeof pages[name] === 'object',
        `${locale}.json has no pages.${name} to send`,
      );
    for (const root of CLIENT_MESSAGE_ROOTS)
      assert.ok(messages(locale)[root], `${locale}.json has no ${root} to send`);
  }
});

test('the list itself is not empty and has no duplicates', () => {
  const all = [...CLIENT_MESSAGE_ROOTS, ...CLIENT_PAGE_NAMESPACES];
  assert.ok(all.length > 0);
  assert.equal(new Set(all).size, all.length);
});
