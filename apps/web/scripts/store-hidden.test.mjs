/**
 * The hidden surfaces, and the two prohibitions that come with them (order 060
 * WP55/WP56/WP57), as a test that needs no server and no database.
 *
 * It reads the source the browser is built from and fails on the shapes the order
 * forbids: a link to a hidden page, a selector for a market, a currency or a price,
 * and any price or cart markup in a component. The rendered behaviour (404 for the
 * hidden pages, 410 for the hidden API) is covered by the API suite and by the e2e
 * suite; this file is the cheap check that the code cannot drift back.
 *
 * Run: node --test apps/web/scripts/store-hidden.test.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const SRC = new URL('../src/', import.meta.url).pathname;

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) out.push(...walk(path));
    else if (/\.(ts|tsx)$/.test(entry)) out.push(path);
  }
  return out;
}

const FILES = walk(SRC);
const read = (path) => readFileSync(path, 'utf8');
const relative = (path) => path.slice(SRC.length);

/** The source without its comments: the greps below are about code, and a comment
 *  that explains why a control is gone is not the control. */
function code(path) {
  return read(path)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

/** Every source file under src/, with its path, for the greps below. */
function hits(pattern) {
  return FILES.filter((path) => pattern.test(code(path))).map(relative);
}

test('the flags are the order: store and dealers off, service centres and contact on', () => {
  const features = read(join(SRC, 'lib/features.ts'));
  assert.match(features, /STORE:\s*false/);
  assert.match(features, /DEALERS:\s*false/);
  assert.match(features, /WORKSHOPS:\s*true/);
  assert.match(features, /CONTACT:\s*true/);
});

test('the dealer page is hidden behind its flag rather than deleted', () => {
  const page = read(join(SRC, 'app/[locale]/dealers/page.tsx'));
  assert.match(page, /if \(!FEATURES\.DEALERS\) notFound\(\);/);
  // The page itself still exists, with the components and the records behind it.
  assert.match(page, /DealersBrowser/);
  assert.match(page, /DEALER/);
});

test('the market browser is hidden, because the site publishes one market', () => {
  const page = read(join(SRC, 'app/[locale]/markets/page.tsx'));
  assert.match(page, /if \(!FEATURES\.MARKETS\) notFound\(\);/);
});

test('the navigation links to the dealer directory only while it is on', () => {
  const layout = read(join(SRC, 'app/[locale]/layout.tsx'));
  assert.match(layout, /FEATURES\.DEALERS \? \[\{ href: `\/\$\{locale\}\/dealers`/);
  // No unguarded dealers link is left in the bar.
  const unguarded = layout
    .split('\n')
    .filter((line) => line.includes('/dealers') && !line.includes('FEATURES.DEALERS'));
  assert.deepEqual(unguarded, []);
});

test('no page of the store exists in the web app at all', () => {
  for (const route of ['cart', 'checkout', 'orders']) {
    const page = join(SRC, 'app/[locale]', route, 'page.tsx');
    assert.equal(
      FILES.includes(page),
      false,
      `a store page is back at ${relative(page)}; the order keeps it out of this build`,
    );
  }
});

test('no cart control is drawn anywhere', () => {
  assert.deepEqual(hits(/AddToCart|CartButton|CheckoutButton|ContactDealerButton/), []);
});

test('no component draws a price', () => {
  const components = FILES.filter((path) => relative(path).startsWith('components/'));
  const withPrice = components.filter((path) => /price/i.test(code(path))).map(relative);
  assert.deepEqual(withPrice, []);
});

test('no selector offers a market, a currency or a price', () => {
  assert.deepEqual(hits(/<select[^>]*name="market"/), []);
  assert.deepEqual(hits(/<select[^>]*name="currency"/), []);
  assert.deepEqual(hits(/<select[^>]*name="price"/), []);
  assert.deepEqual(hits(/name="priceMin"|name="priceMax"/), []);
});

test('the API client asks for no market, no currency and no price', () => {
  const api = code(join(SRC, 'lib/api.ts'));
  for (const field of ['market', 'price', 'currency', 'priceMin', 'priceMax']) {
    assert.doesNotMatch(
      api,
      new RegExp(`^\\s+${field}\\?:`, 'm'),
      `VehicleFilters still carries ${field}`,
    );
  }
  const filters = code(join(SRC, 'lib/search-filters.ts'));
  assert.doesNotMatch(filters, /price-asc|price-desc|priceMin|priceMax|currency/);
});

test('the one market is stated in one place', () => {
  const market = read(join(SRC, 'lib/market.ts'));
  assert.match(market, /export const MARKET = 'EG'/);
});
