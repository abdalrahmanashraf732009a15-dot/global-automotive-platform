/**
 * Every message path that lives in data must resolve (order 068, 18 Dec 2026).
 *
 * The studio's feature list and its blocked-category list carry message keys as data. Two of
 * them pointed at namespaces that do not exist (`studioBuild.needs.tyres`,
 * `studioBuild.features.view3d`), and next-intl renders a missing key as the key path itself,
 * so the page showed "studioBuild.needs.tyres" to the reader. This test reads the real
 * message files and fails on any path that does not resolve in both locales.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/message-paths.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { STUDIO_FEATURES } from '../src/lib/3d/studio-config.ts';
import { DECLARED_CATEGORIES } from '../src/lib/3d/part-catalog.ts';

const load = (locale: string) =>
  JSON.parse(
    readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8'),
  ) as Record<string, unknown>;

const messages = { en: load('en'), ar: load('ar') };

const get = (doc: unknown, path: string) =>
  path
    .split('.')
    .reduce<unknown>((o, s) => (o == null ? o : (o as Record<string, unknown>)[s]), doc);

const resolves = (path: string) =>
  typeof get(messages.en, path) === 'string' && typeof get(messages.ar, path) === 'string';

test('every feature label path resolves in both locales', () => {
  assert.ok(STUDIO_FEATURES.length > 0);
  for (const feature of STUDIO_FEATURES) {
    assert.ok(resolves(feature.labelKey), `${feature.id}: ${feature.labelKey} does not resolve`);
  }
});

test('every blocked category names a real need and a real label', () => {
  assert.ok(DECLARED_CATEGORIES.length > 0);
  for (const category of DECLARED_CATEGORIES) {
    assert.ok(resolves(category.labelKey), `${category.id}: ${category.labelKey} does not resolve`);
    // `needs` is a key into studioBuild.blockedNeeds, not a message path.
    assert.ok(
      resolves(`studioBuild.blockedNeeds.${category.needs}`),
      `${category.id}: needs "${category.needs}" is not a key of studioBuild.blockedNeeds`,
    );
    assert.doesNotMatch(category.needs, /\./, `${category.id}: needs must be a bare key`);
  }
});

test('every garage board label resolves where the page reads it', () => {
  const page = readFileSync(
    new URL('../src/app/[locale]/garage/page.tsx', import.meta.url),
    'utf8',
  );
  assert.match(page, /getTranslations\('pages\.garage\.activity'\)/);
  assert.match(page, /title=\{activity\.closedTitle\}/);
  assert.match(page, /body=\{activity\.closedBody\}/);
  const block = /const boardLabels = Object\.fromEntries\(\s*\[([\s\S]*?)\]\.map/.exec(page)?.[1];
  assert.ok(block, 'garage board label list is present');
  const keys = [...block.matchAll(/'([A-Za-z]+)'/g)].map((m) => m[1]);
  assert.ok(keys.length > 40, `expected the full garage label list, got ${keys.length}`);
  for (const key of keys) {
    const path = key === 'toStudio' ? `pages.garage.${key}` : `pages.garage.activity.${key}`;
    assert.ok(resolves(path), `${path} does not resolve in both locales`);
  }
  assert.ok(resolves('pages.garage.activity.closedTitle'));
  assert.ok(resolves('pages.garage.activity.closedBody'));
});
