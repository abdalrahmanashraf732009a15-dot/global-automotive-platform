/**
 * The WP58 gate's own tests.
 *
 * Three things are proved here, and each one is a failure this package actually had:
 *
 *   1. the robots.txt reader says no to the right pages — the first version treated `*` as a
 *      literal, so `Disallow: /*?add-to-cart=` matched every path and refused three brands it
 *      should have read;
 *   2. the catalogue on disk passes every rule, at its real size (301 models, 47 brands);
 *   3. the rules themselves bite. Each case below is one row that breaks one rule, and the
 *      price case is the regression that matters: the Nissan Egypt page publishes a JSON blob
 *      per model with the dealer's `modelPrice`, and three rows once cited it as their evidence
 *      line. A price in an evidence line is now refused, whether it is written "1,400,000 EGP"
 *      or `"modelPrice":"1189999"`.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractCandidates,
  htmlToText,
  robotsAllows,
  robotsPatternMatches,
} from '../agent-scraper.js';
import { editDistance, findDuplicates, foldName } from '../dedupe.js';
import {
  loadCatalogue,
  snapshotBody,
  validate,
  type BrandFile,
  type Catalogue,
  type ModelRow,
} from '../validate.js';

describe('robots.txt', () => {
  it('treats * as a wildcard, not a literal', () => {
    assert.equal(robotsPatternMatches('/*?add-to-cart=', '/buying-guide/'), false);
    assert.equal(robotsPatternMatches('/*?*page*', '/vehicles/new.html'), false);
    assert.equal(robotsPatternMatches('/*?add-to-cart=', '/shop?add-to-cart=1'), true);
  });

  it('anchors on $ only when the pattern ends with it', () => {
    assert.equal(robotsPatternMatches('/*.pdf$', '/docs/brochure.pdf'), true);
    assert.equal(robotsPatternMatches('/*.pdf$', '/docs/brochure.pdf.html'), false);
    assert.equal(robotsPatternMatches('/models/', '/models/x'), true);
    assert.equal(robotsPatternMatches('/models/', '/cars/x'), false);
  });

  it('lets a longer Allow override a shorter Disallow, and an empty file allow everything', () => {
    const rules = 'User-agent: *\nDisallow: /en/\nAllow: /en/models/\n';
    assert.equal(robotsAllows(rules, '/en/models/corolla').allowed, true);
    assert.equal(robotsAllows(rules, '/en/dealers').allowed, false);
    assert.equal(robotsAllows('', '/anything').allowed, true);
  });
});

describe('page text to candidates', () => {
  it('keeps headings, drops scripts, and decodes entities', () => {
    const page = htmlToText(
      '<html><head><title>Kia Egypt</title></head><body><script>var x=1</script>' +
        '<h2>The Sportage</h2><h3>EV6</h3><p>Cars &amp; vans</p></body></html>',
    );
    assert.equal(page.title, 'Kia Egypt');
    assert.deepEqual(
      page.headings.map((h) => h.line),
      ['## The Sportage', '### EV6'],
    );
    assert.match(page.text, /Cars & vans/);
    assert.doesNotMatch(page.text, /var x/);
  });

  it('proposes headings and skips navigation words and the brand itself', () => {
    const page = htmlToText('<title>MG</title><h2>HS</h2><h2>Models</h2><h2>MG</h2><h2>MG7</h2>');
    const names = extractCandidates(page, 'MG', 'https://example.test').map((c) => c.name);
    assert.deepEqual(names, ['HS', 'MG7']);
  });
});

describe('duplicates', () => {
  it('folds case and punctuation, and measures one edit', () => {
    assert.equal(foldName('The  K4!'), 'the k4');
    assert.equal(editDistance('tiggo 8', 'tiggo 9'), 1);
    assert.ok(editDistance('alpha', 'omega', 2) > 2);
  });

  it('refuses a slug collision and a name collision, and reports near duplicates only for long names', () => {
    const rows = [
      { brand: 'Kia', name: 'EV6', slug: 'kia-ev6', source_id: 'kia-eg' },
      { brand: 'Kia', name: 'ev6', slug: 'kia-ev6', source_id: 'kia-eg' },
      { brand: 'Kia', name: 'X1', slug: 'kia-x1', source_id: 'kia-eg' },
      { brand: 'Kia', name: 'X2', slug: 'kia-x2', source_id: 'kia-eg' },
      { brand: 'MG', name: 'Tiggo 8', slug: 'mg-tiggo-8', source_id: 'mg-eg' },
      { brand: 'MG', name: 'Tiggo 9', slug: 'mg-tiggo-9', source_id: 'mg-eg' },
    ];
    const result = findDuplicates(rows);
    assert.equal(result.slugCollisions.length, 1);
    assert.equal(result.nameCollisions.length, 1);
    assert.deepEqual(result.nearDuplicates, ['MG: "Tiggo 8" ~ "Tiggo 9"']);
  });
});

describe('the catalogue on disk', () => {
  const catalogue = loadCatalogue();

  it('passes every rule at its real size', () => {
    const result = validate(catalogue, { minModels: 300, minBrands: 35 });
    const failed = result.checks.filter((c) => !c.passed);
    assert.deepEqual(failed, []);
    assert.ok(result.models >= 300, `${result.models} models`);
    assert.ok(result.brands >= 35, `${result.brands} brands`);
  });

  it('has a source for every model and no row that sets a verification level', () => {
    const rows = catalogue.brands.flatMap((b) => b.data.models);
    assert.equal(rows.length, 301);
    assert.equal(rows.filter((r) => !r.source_id).length, 0);
    assert.equal(rows.filter((r) => 'verification_status' in r).length, 0);
  });
});

describe('the rules bite', () => {
  const catalogue = loadCatalogue();
  const nissan = catalogue.registry.sources.find((s) => s.id === 'nissan-eg')!;

  /** One brand file around a single row, so a failure names exactly one rule. */
  function withRow(row: Partial<ModelRow>, brand = 'Nissan'): Catalogue {
    const data: BrandFile = {
      brand,
      manufacturer: brand === 'Nissan' ? 'Nissan' : 'Kia',
      market: 'Egypt',
      models: [
        {
          name: 'SUNNY',
          slug: 'nissan-sunny',
          body_style: null,
          source_id: 'nissan-eg',
          evidence_kind: 'page_line',
          evidence: 'SUNNY',
          ...row,
        } as ModelRow,
      ],
    };
    return { registry: catalogue.registry, brands: [{ file: 'test.json', data }] };
  }

  function failures(c: Catalogue): string[] {
    return validate(c, { minModels: 1, minBrands: 1 })
      .checks.filter((check) => !check.passed)
      .map((check) => `${check.name}: ${check.detail}`);
  }

  it('accepts a row the page prints', () => {
    assert.deepEqual(failures(withRow({})), []);
  });

  it('refuses a row with no source, or a source that is not in the registry', () => {
    assert.match(failures(withRow({ source_id: '' })).join(' '), /no source_id/);
    assert.match(failures(withRow({ source_id: 'nope-eg' })).join(' '), /not in the registry/);
  });

  it('refuses a name the snapshot does not print, and evidence that is not in the snapshot', () => {
    assert.match(
      failures(withRow({ name: 'SUNNY Z', slug: 'nissan-sunny-z' })).join(' '),
      /does not print the name/,
    );
    assert.match(failures(withRow({ evidence: 'SUNNY (2026)' })).join(' '), /not in nissan-eg/);
  });

  it('refuses a price in an evidence line, in either shape', () => {
    assert.equal(nissan.id, 'nissan-eg');
    // The regression: the page's own JSON blob, which carries the dealer's modelPrice.
    const json = readLine('nissan-eg', '"new-juke"');
    assert.match(failures(withRow({ evidence: json })).join(' '), /carries a price/);
    // A plain currency amount.
    assert.match(
      failures(withRow({ evidence: 'SUNNY from 820,000 EGP' })).join(' '),
      /carries a price|not in nissan-eg/,
    );
  });

  it('refuses a field this package never read', () => {
    assert.match(
      failures(withRow({ price_amount: 820000 } as Partial<ModelRow>)).join(' '),
      /unknown key price_amount/,
    );
    assert.match(
      failures(withRow({ body_style: 'SUV' })).join(' '),
      /body_style SUV was never read/,
    );
  });

  it('refuses a year the evidence does not print, and a duplicate slug', () => {
    assert.match(
      failures(withRow({ model_year: 2024 })).join(' '),
      /model_year 2024 is not printed/,
    );
    const two = withRow({});
    two.brands[0].data.models.push({ ...two.brands[0].data.models[0] });
    assert.match(failures(two).join(' '), /already used by/);
  });

  it('refuses a package smaller than the order asks for', () => {
    const result = validate(withRow({}), { minModels: 300, minBrands: 35 });
    assert.equal(result.checks.find((c) => c.name.startsWith('at least 300'))?.passed, false);
    assert.equal(result.checks.find((c) => c.name.startsWith('at least 35'))?.passed, false);
  });

  it('refuses a row that claims a verification level in the file layer', () => {
    assert.match(
      failures(withRow({ verification_status: 'verified' } as Partial<ModelRow>)).join(' '),
      /unknown key verification_status/,
    );
  });
});

/** A line of a snapshot, for the tests that need the page's own words. */
function readLine(sourceId: string, needle: string): string {
  const catalogue = loadCatalogue();
  const source = catalogue.registry.sources.find((s) => s.id === sourceId)!;
  const line = snapshotBody(source.snapshot)
    .split('\n')
    .find((l) => l.includes(needle));
  assert.ok(line, `no line containing ${needle} in ${sourceId}`);
  return line.trim();
}
