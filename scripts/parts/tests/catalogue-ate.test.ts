import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ATE_DRUM_BRAKES,
  CATEGORY_BY_COMPONENT,
  ateClaims,
  ateProducts,
  parseAte,
  summariseAte,
} from '../catalogue-ate.js';
import { validatePartFeeds } from '../validate-parts.js';

/**
 * A page of the catalogue's layout, not of its data: the column positions and the
 * header shape are what the parser reads, and these rows are made up so the test
 * needs no PDF.
 */
const page = [
  ' 03.0137-9999.9   699999',
  '                    Bremsbackensatz',
  '',
  ' BMW - Z3 Coupe (E36) 04/97→06/03',
  '          Bremsbackensatz, Feststellbremse',
  'M                     239 06/01→06/03    → 12/02   03.0137-0150.2 650150 Ø 180 x 25',
  'M 3.2                 239 06/01→01/03    → 12/02   03.0137-0150.2 650150 Ø 180 x 25',
  ' BMW - Z3 Roadster (E36) 10/95→01/03',
  '          Bremstrommel',
  '1.9                   103 10/95→01/03             03.0137-0305.2 650305 Ø 185 x 20',
  ' FORD - FIESTA IV (JA_, JB_) 08/95→12/02',
  '          Seilzug, Feststellbremse',
  '1.3                    44 08/95→12/02             24.3727-0747.2 580747 L= 1252',
].join('\n');

/** The parser reads the applications section (printed pages 359-955), so put the sample inside it. */
const onPage = (text: string): string => `${'\f'.repeat(400)}${text}`;

describe('reading the ATE drum-brake catalogue', () => {
  it('files only the components the taxonomy has a category for', () => {
    assert.deepEqual(Object.keys(CATEGORY_BY_COMPONENT).sort(), [
      'Bremsbackensatz',
      'Bremsbackensatz, Feststellbremse',
      'Bremstrommel',
    ]);
    assert.equal(CATEGORY_BY_COMPONENT.Bremstrommel, 'brake-drum');
    assert.equal(CATEGORY_BY_COMPONENT['Seilzug, Feststellbremse'], undefined);
  });

  it('reads the make, model, platform and years off the model header', () => {
    const row = parseAte(onPage(page)).rows[0];
    assert.ok(row, 'no row was read');
    assert.equal(row.brand, 'BMW');
    assert.equal(row.model, 'Z3 Coupe');
    assert.equal(row.platform, 'E36');
    // The header prints 04/97→06/03: April 1997 to June 2003. The month is not the year.
    assert.equal(row.modelYearFrom, 1997);
    assert.equal(row.modelYearTo, 2003);
    assert.equal(row.partNumber, '03.0137-0150.2');
    assert.equal(row.shortCode, '650150');
    assert.equal(row.printedPage, 400 + ATE_DRUM_BRAKES.pageOffset, 'the page the sample sits on');
  });

  it('counts a row with no header above it as unlinked instead of guessing a make', () => {
    const parsed = parseAte(onPage(page));
    assert.equal(parsed.unlinked, 1, 'the product-list row at the top has no make');
    assert.equal(parsed.total, 5);
    assert.equal(
      parsed.rows.every((row) => row.brand !== null),
      true,
    );
  });

  it('makes one product per part number, and only for a filed category', () => {
    const products = ateProducts(parseAte(onPage(page)).rows);
    assert.deepEqual(
      products.map((product) => `${product.mpn} ${product.category}`),
      ['03.0137-0150.2 brake-shoe', '03.0137-0305.2 brake-drum'],
    );
    assert.equal(
      products.every((product) => product.brand === 'ATE'),
      true,
    );
    assert.match(products[0]!.sourceUrl, /#page=\d+$/);
    assert.match(products[0]!.description, /Bremsbackensatz/);
  });

  it('dates a claim by the engine row that prints the number, not by the model header', () => {
    const { claims, withoutCategory } = ateClaims(parseAte(onPage(page)).rows);
    // The header says the Z3 Coupe series starts in 1997; the row that prints the shoe
    // says 06/01→06/03, and that is the fitment the catalogue claims.
    assert.deepEqual(
      claims.map((claim) => `${claim.sku} ${claim.brand} ${claim.model} ${claim.modelYear}`),
      ['ATE-03.0137-0150.2 BMW Z3 Coupe 2001', 'ATE-03.0137-0305.2 BMW Z3 Roadster 1995'],
    );
    assert.equal(withoutCategory, 1, 'the handbrake cable row has no category');
    assert.equal(
      claims.every((claim) => claim.note.includes('printed page')),
      true,
    );
  });

  it('reads a header with no end date, instead of giving its rows to the model above', () => {
    const parsed = parseAte(
      onPage(
        [
          ' OPEL - COMBO Kasten (X12) 10/01→',
          '           Bremstrommel',
          '1.6                       64 10/01→            03.0137-0445.2 650445 Ø 294 x 47',
        ].join('\n'),
      ),
    );
    assert.equal(parsed.unlinked, 0);
    assert.equal(parsed.rows.length, 1);
    assert.equal(parsed.rows[0]!.model, 'COMBO Kasten');
    assert.equal(parsed.rows[0]!.modelYearFrom, 2001);
    assert.equal(parsed.rows[0]!.modelYearTo, null);
    assert.equal(parsed.rows[0]!.engineYearFrom, 2001);
  });

  it('reads a make with a diaeresis, which the old character class dropped', () => {
    const parsed = parseAte(
      onPage(
        [
          ' CITROËN - C3 I (SC_) 04/10→09/13',
          '          Bremstrommel',
          '1.4                       54 04/10→09/13            03.0137-0445.2 650445 Ø 294 x 47',
        ].join('\n'),
      ),
    );
    assert.equal(parsed.unmatchedHeaders.length, 0);
    assert.equal(parsed.rows[0]!.brand, 'CITROËN');
    assert.equal(parsed.rows[0]!.model, 'C3 I');
  });

  it('refuses a header-shaped line it cannot read, instead of giving its rows to the model above', () => {
    // An en dash where the catalogue prints a hyphen: the header does not parse, and
    // silently filing these rows under BMW is the failure this guard exists to stop.
    const parsed = parseAte(
      onPage(
        [
          ' BMW - 3 (E46) 04/98→12/05',
          '          Bremstrommel',
          ' CITROËN \u2013 C3 I (SC_) 04/10→09/13',
          '1.4                       54 04/10→09/13            03.0137-0445.2 650445 Ø 294 x 47',
        ].join('\n'),
      ),
    );
    assert.equal(parsed.unmatchedHeaders.length, 1);
    assert.match(parsed.unmatchedHeaders[0]!.line, /CITRO/);
  });

  it('reports what it left out rather than dropping it silently', () => {
    const summary = summariseAte(parseAte(onPage(page)));
    assert.deepEqual(summary, {
      applicationRows: 5,
      unlinkedRows: 1,
      products: 2,
      claims: 2,
      vehicles: 2,
      makes: 1,
      withoutCategory: 1,
      merged: 1,
    });
  });

  it('passes the feed gate it will be published through', () => {
    const parsed = parseAte(onPage(page));
    const feed = {
      sourceKey: ATE_DRUM_BRAKES.key,
      documentUrl: ATE_DRUM_BRAKES.url,
      partNumber: /^\d{2}\.\d{4}-\d{4}\.\d$/,
    };
    const report = validatePartFeeds(ateProducts(parsed.rows), ateClaims(parsed.rows).claims, feed);
    assert.deepEqual(report.errors, []);
    assert.equal(report.products, 2);
    assert.equal(report.claims, 2);
  });

  it('refuses a part number that is not the shape ATE prints', () => {
    const parsed = parseAte(onPage(page));
    const feed = {
      sourceKey: ATE_DRUM_BRAKES.key,
      documentUrl: ATE_DRUM_BRAKES.url,
      partNumber: /^\d{2}\.\d{4}-\d{4}\.\d$/,
    };
    const broken = ateProducts(parsed.rows).map((product) =>
      product.mpn === '03.0137-0305.2' ? { ...product, mpn: 'WP44-0001' } : product,
    );
    const report = validatePartFeeds(broken, ateClaims(parsed.rows).claims, feed);
    assert.ok(
      report.errors.some((error) => error.includes('not a part number this document prints')),
    );
  });
});
