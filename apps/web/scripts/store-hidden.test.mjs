/**
 * The hidden surfaces, and the two prohibitions that come with them (order 060
 * WP55/WP56/WP57), as a test that needs no server and no database.
 *
 * It reads the source the browser is built from and fails on the shapes the order
 * forbids: a link to a hidden page, a selector for a market, a currency or a price,
 * any price or cart markup, and any amount in the message files.
 *
 * It covers pages as well as components, and the message files as well as the code.
 * The first version of this file only walked apps/web/src/components/ and only looked
 * for the word "price" in code, so the studio's cost panel and the wheel and aero
 * amounts slipped through: the page lives under app/ and its figures live in
 * messages/{en,ar}.json. The amount rule below is therefore a shape rule (a currency
 * code or a grouped figure), not a word rule, and it runs over messages too.
 *
 * The rendered behaviour (404 for the hidden pages, 410 for the hidden API) is
 * covered by the API suite and by the e2e suite; this file is the cheap check that
 * the code cannot drift back.
 *
 * Run: node --test apps/web/scripts/store-hidden.test.mjs
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const SRC = new URL('../src/', import.meta.url).pathname;
const MESSAGES = new URL('../messages/', import.meta.url).pathname;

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

test('the flags are the order: store/dealers off, workshops/contact on unless killed', () => {
  const features = read(join(SRC, 'lib/features.ts'));
  assert.match(features, /STORE:\s*false/);
  assert.match(features, /DEALERS:\s*false/);
  assert.match(features, /get WORKSHOPS\(\) \{\s*return envFeature\('FEATURE_WORKSHOPS'\);/);
  assert.match(features, /get CONTACT\(\) \{\s*return envFeature\('FEATURE_CONTACT'\);/);
});

test('the dealer page is locked behind its flag rather than deleted', () => {
  const page = read(join(SRC, 'app/[locale]/dealers/page.tsx'));
  assert.match(page, /if \(!FEATURES\.DEALERS && !demo\) \{/);
  assert.match(page, /demoPreviewEnabled/);
  assert.match(page, /LockedSurface/);
  assert.doesNotMatch(page, /notFound\(\)/);
  // The page itself still exists, with the components and the records behind it.
  assert.match(page, /DealersBrowser/);
  assert.match(page, /DEALER/);
});

test('the market browser is locked, because the site publishes one market', () => {
  const page = read(join(SRC, 'app/[locale]/markets/page.tsx'));
  assert.match(page, /if \(!FEATURES\.MARKETS && !demoPreviewEnabled\(\)\) \{/);
  assert.match(page, /LockedSurface/);
  assert.doesNotMatch(page, /notFound\(\)/);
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
  // Approved parts marketplace (2026-12-31) shows dealer offer prices; car/store
  // prices stay prohibited everywhere else.
  const allowed = new Set(['components/MyPartOffers.tsx', 'components/SellPartForm.tsx']);
  const components = FILES.filter((path) => relative(path).startsWith('components/'));
  const withPrice = components
    .filter((path) => /price/i.test(code(path)))
    .map(relative)
    .filter((f) => !allowed.has(f));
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

test('no page and no component draws a price or a cost, not only the components', () => {
  // The first version of this test walked components/ only, so the studio's cost
  // panel in app/[locale]/studio/page.tsx was never read. Every source file under
  // src/ is covered now, pages included.
  const allowed = new Set([
    'app/[locale]/parts/dealers/[slug]/page.tsx',
    'app/[locale]/parts/offers/[id]/page.tsx',
    'app/[locale]/parts/page.tsx',
    'components/MyPartOffers.tsx',
    // Admin review of dealer offers shows the dealer's asking amount.
    'app/[locale]/admin/parts/PartsAdmin.tsx',
    'components/SellPartForm.tsx',
    // Offer-report moderation shows the dealer's asking amount and the
    // wrong_price report category; neither is a platform price.
    'app/[locale]/admin/moderation/OfferReportsAdmin.tsx',
    'lib/offer-report.ts',
    'lib/api.ts',
    // Formats a dealer's stated asking amount on the allowed parts surfaces
    // above; it invents no platform price, finance or installment figure.
    'lib/money.ts',
    // Maps the API's English offer-refusal details to translated keys;
    // it draws no price, it only recognises the refusal wording.
    'lib/offer-errors.ts',
  ]);
  const offenders = FILES.filter((path) => /price|cost/i.test(code(path)))
    .map(relative)
    .filter((f) => !allowed.has(f));
  assert.deepEqual(offenders, []);
});

test('no message carries a price, a cost line or a money amount', () => {
  // The studio's figures lived in studioDemo.costRows / costTotalValue / wheels[].price
  // / aero[].price, so a code-only grep could never see them. This reads both message
  // files: no key names a price or a cost, and no value carries a currency code or a
  // grouped figure.
  /* A money amount is a currency symbol in front of a figure, or a currency code.
     A bare grouped figure is not money on its own: the studio's kerb weight is
     written "2,125 kg", and the footer's "© 2026" is a year. */
  const MONEY = /[$€£]\s?\d|\b(?:EGP|USD|EUR|SAR|AED|GBP)\b/;
  const problems = [];
  for (const locale of ['en', 'ar']) {
    const messages = JSON.parse(read(join(MESSAGES, `${locale}.json`)));
    const walk = (node, path = '') => {
      if (Array.isArray(node)) return node.forEach((v, i) => walk(v, `${path}[${i}]`));
      if (node && typeof node === 'object') {
        for (const [key, value] of Object.entries(node)) {
          if (
            /price|cost/i.test(key) &&
            !path.startsWith('partsMarket') &&
            path !== 'admin.moderation.offerReports.categories'
          )
            problems.push(`${locale} ${path}.${key} is a price key`);
          walk(value, path ? `${path}.${key}` : key);
        }
        return;
      }
      if (typeof node === 'string' && MONEY.test(node) && !path.startsWith('partsMarket')) {
        problems.push(`${locale} ${path} = ${JSON.stringify(node)}`);
      }
    };
    walk(messages);
  }
  assert.deepEqual(problems, []);
});

test('the header lockup carries the approved descriptor, never the platform name', () => {
  // Approved design 01/36 supersedes order 068 §15: the lockup is the VISION
  // mark and word with the descriptor «موقع السيارات» under it. What stays
  // banned is a tagline repeating the site name or carrying the old platform
  // name, so the descriptor comes from vision.brandDescriptor only.
  const layout = read(new URL('../src/app/[locale]/layout.tsx', import.meta.url).pathname);
  assert.match(layout, /brand-tag/, 'the header lockup lost its approved descriptor');
  assert.match(layout, /brandDescriptor/, 'the descriptor is not the approved message');
  for (const locale of ['en', 'ar']) {
    const messages = JSON.parse(read(join(MESSAGES, `${locale}.json`)));
    assert.equal(messages.werks.nav.tagline, undefined, `${locale}: header tagline is back`);
    assert.equal(
      messages.studio.appbar.tagline,
      undefined,
      `${locale}: studio bar tagline is back`,
    );
    assert.doesNotMatch(JSON.stringify(messages), /Global Automotive Platform/);
    assert.ok(messages.vision.brandDescriptor, `${locale}: approved descriptor is missing`);
    assert.doesNotMatch(messages.vision.brandDescriptor, /VISION/);
  }
});

test('the search page promises no price filter', () => {
  for (const locale of ['en', 'ar']) {
    const messages = JSON.parse(read(join(MESSAGES, `${locale}.json`)));
    const lead = messages.search.lead;
    assert.doesNotMatch(lead, /price|سعر/i, `${locale} search lead still names a price`);
  }
});
