import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  CATALOGUE,
  fitmentClaims,
  monthYearToYear,
  parseCatalogue,
  readBrands,
  sparkPlugProducts,
  splitModelSeries,
} from '../catalogue-ngk.js';
import type { FeedClaim, FeedPart } from '../catalogue-ngk.js';
import { validatePartFeeds } from '../validate-parts.js';

/**
 * A page of the catalogue's layout, not of its data: the column positions are what
 * the parser reads, and these rows are made up so the test does not need the PDF.
 * The section boundaries are set by the real catalogue's printed pages, so the
 * rows here are placed at a printed page inside each section.
 */
const SPARK_PAGE = CATALOGUE.sparkPlugPages[0] + 1;
const GLOW_PAGE = CATALOGUE.glowPlugPages[0] + 1;

/** A text file with each body on the page index the parser derives from its printed page. */
function build(pages: { printed: number; body: string }[]): string {
  const last = Math.max(...pages.map((entry) => entry.printed + CATALOGUE.pageOffset));
  const out: string[] = Array.from({ length: last + 1 }, () => '');
  out[2] = 'MANUFACTURERS\nABARTH174            GEELY319                   OPEL456\n';
  out[3] = 'FORD298              TOYOTA563                  VOLKSWAGEN588\n';
  for (const entry of pages) {
    out[entry.printed + CATALOGUE.pageOffset] = `${entry.body}\n\n${entry.printed}\n`;
  }
  return out.join('\f');
}

const sparkBody =
  'ABARTH\n' +
  '500 / 595 / 695\n' +
  '1.4 (312.AXD1A)                   1.4    99   4   08.08 -      312 A1.000        0,8   IKR9J8      93311\n' +
  'FORD\n' +
  'FOCUS C-MAX (DM2)\n' +
  '1.8 16V              1.8    85   4   10.98 - 11.04 EYDI, EYDJ, EYDL    1,0   TR5A-10      0005\n' +
  'TOYOTA\n' +
  'AYGO, CAMRY, C-HR\n' +
  '1.5                  1.5    53   4   05.05 -      1NZ-FXE              0,8   DILKAR6T8   96210\n';

describe('reading the NGK catalogue', () => {
  it('reads the makes from the catalogue index, not from a list in this file', () => {
    const brands = readBrands(['', '', 'ABARTH174   GEELY319   OPEL456', 'TOYOTA563']);
    assert.deepEqual(brands, ['ABARTH', 'GEELY', 'OPEL', 'TOYOTA']);
  });

  it('turns the printed month and year into a model year', () => {
    assert.equal(monthYearToYear('08.08'), 2008);
    assert.equal(monthYearToYear('02.97'), 1997);
    assert.equal(monthYearToYear('10.18'), 2018);
  });

  it('keeps the model series and separates the platform code', () => {
    assert.deepEqual(splitModelSeries('145 (930_)'), { model: '145', platform: '930_' });
    assert.deepEqual(splitModelSeries('PUNTO'), { model: 'PUNTO', platform: null });
  });

  it('reads a row with its make, model, part number and page', () => {
    const parsed = parseCatalogue(build([{ printed: SPARK_PAGE, body: sparkBody }]));
    const abarth = parsed.rows.find((row) => row.brand === 'ABARTH');
    assert.ok(abarth, 'the ABARTH row was not read');
    assert.equal(abarth.model, '500 / 595 / 695');
    assert.equal(abarth.plugType, 'IKR9J8');
    assert.equal(abarth.stockNumber, '93311');
    assert.equal(abarth.yearFrom, 2008);
    assert.equal(abarth.yearTo, null);
    assert.equal(abarth.printedPage, SPARK_PAGE);
  });

  it('carries the make across a row that follows a wrapped variant line', () => {
    const parsed = parseCatalogue(build([{ printed: SPARK_PAGE, body: sparkBody }]));
    const ford = parsed.rows.find((row) => row.stockNumber === '0005');
    assert.ok(ford);
    assert.equal(ford.brand, 'FORD');
    assert.equal(ford.model, 'FOCUS C-MAX (DM2)');
    assert.equal(ford.yearTo, 2004);
  });

  it('makes one product per part number, on the first page that prints it', () => {
    const text = build([
      { printed: SPARK_PAGE, body: sparkBody },
      { printed: SPARK_PAGE + 1, body: sparkBody },
    ]);
    const products = sparkPlugProducts(parseCatalogue(text).rows);
    assert.deepEqual(products.map((part) => part.mpn).sort(), ['0005', '93311', '96210']);
    assert.equal(products[0]?.sourceUrl.startsWith(CATALOGUE.url), true);
    assert.match(products[0]?.sourceUrl ?? '', /#page=\d+$/);
    assert.equal(
      products.every((part) => part.category === 'spark-plug'),
      true,
    );
  });

  it('claims a fitment only where the page names one model series', () => {
    const { claims, ambiguous } = fitmentClaims(
      parseCatalogue(build([{ printed: SPARK_PAGE, body: sparkBody }])).rows,
    );
    assert.equal(
      ambiguous,
      2,
      'the slash-separated ABARTH row and the comma-separated TOYOTA row are counted, not claimed',
    );
    assert.deepEqual(
      claims.map((claim) => `${claim.brand} ${claim.model} ${claim.modelYear}`),
      ['FORD FOCUS C-MAX 1998'],
    );
    assert.equal(
      claims.every((claim) => claim.note.includes('printed page')),
      true,
    );
  });

  it('leaves the glow plug section out, because the taxonomy has no glow plug', () => {
    const glowBody =
      'DACIA\n' +
      'LOGAN MCV II\n' +
      '1.5 dCi                           1.5    55   4   02.13 -      K9K 612       4.4 Y1035AS    94103\n';
    const products = sparkPlugProducts(
      parseCatalogue(build([{ printed: GLOW_PAGE, body: glowBody }])).rows,
    );
    assert.deepEqual(products, []);
  });
});

describe('the WP44 feed gate', () => {
  const part: FeedPart = {
    sku: 'NGK-93311',
    mpn: '93311',
    name: 'NGK IKR9J8',
    brand: 'NGK',
    category: 'spark-plug',
    description: 'Spark plug',
    sourceKey: CATALOGUE.key,
    sourceUrl: `${CATALOGUE.url}#page=174`,
    fetchedAt: CATALOGUE.retrievedAt,
  };
  const claim: FeedClaim = {
    sku: 'NGK-93311',
    brand: 'ABARTH',
    model: '500',
    modelYear: 2008,
    note: 'Read from the catalogue, printed page 174.',
    sourceKey: CATALOGUE.key,
    sourceUrl: `${CATALOGUE.url}#page=174`,
    fetchedAt: CATALOGUE.retrievedAt,
  };

  it('passes a row that names its page', () => {
    assert.deepEqual(validatePartFeeds([part], [claim]).errors, []);
  });

  it('refuses an invented part number', () => {
    const errors = validatePartFeeds([{ ...part, mpn: 'WP44-000001' }], []).errors;
    assert.ok(errors.some((error) => error.includes('not a part number this document prints')));
  });

  it('refuses a category outside the 100', () => {
    const errors = validatePartFeeds([{ ...part, category: 'glow-plug' }], []).errors;
    assert.ok(errors.some((error) => error.includes('not one of the seeded 100')));
  });

  it('refuses a row with no page and no fetch day', () => {
    const errors = validatePartFeeds(
      [{ ...part, sourceUrl: CATALOGUE.url, fetchedAt: '' }],
      [],
    ).errors;
    assert.ok(errors.some((error) => error.includes('does not cite a page')));
    assert.ok(errors.some((error) => error.includes('not a real day')));
  });

  it('refuses a claim for a part that is not in the feed', () => {
    const errors = validatePartFeeds([part], [{ ...claim, sku: 'NGK-999999' }]).errors;
    assert.ok(errors.some((error) => error.includes('no part in the products feed')));
  });

  it('refuses the same fitment twice', () => {
    const errors = validatePartFeeds([part], [claim, { ...claim }]).errors;
    assert.ok(errors.some((error) => error.includes('same fitment appears twice')));
  });
});
