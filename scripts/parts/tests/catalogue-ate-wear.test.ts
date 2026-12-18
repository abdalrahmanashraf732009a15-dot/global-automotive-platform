import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ATE_WEAR_PARTS,
  categoryOfFamily,
  parseWear,
  summariseWear,
  wearClaims,
  wearProducts,
} from '../catalogue-ate-wear.js';
import { validatePartFeeds } from '../validate-parts.js';

/**
 * A page in the wear catalogue's layout, not its data: the column positions and the
 * header shape are what the parser reads. The part numbers are the document's own
 * families, and the rows are made up so the test needs no PDF.
 */
const header = '  AUDI A3 / A3 (8V) Sportback (12-)';
const page = [
  '                                                    kW',
  header,
  '              1.6 TDI quattro                       81                05.15            PR: 1KJ,1KY,2ED   13.0460-7294.2 607294   elektrische Feststellbremse',
  '              1.8 TFSI quattro                     132                08.12            PR: 1KJ,1KY,2ED',
  '              1.0 TFSI                              85                07.16            PR: 1KE           24.0110-0356.1 410356   elektrische Feststellbremse',
  '              1.2 TFSI                              77                02.13            PR: 1KE',
  '              1.0 TFSI                              85                07.16                              24.0711-6230.3 360310 2   Radsensor',
  '              1.2 TFSI                              77                02.13                              24.8190-0065.2 620065 1   Warnkontakt L=367,4mm',
].join('\n');

/** The parser reads the applications section only, so put the sample on a printed page inside it. */
const onPage = (text: string): string => `${'\f'.repeat(40)}${text}`;

describe('reading the ATE wear-parts catalogue', () => {
  it('reads the make and the model years off the header, not off the row', () => {
    const parsed = parseWear(onPage(page));
    assert.equal(parsed.headers, 1);
    assert.equal(parsed.unlinked, 0);
    assert.deepEqual(
      parsed.rows.map((row) => [row.brand, row.model, row.modelYearFrom, row.modelYearTo]),
      [
        ['AUDI', 'A3 / A3 (8V) Sportback', 2012, null],
        ['AUDI', 'A3 / A3 (8V) Sportback', 2012, null],
        ['AUDI', 'A3 / A3 (8V) Sportback', 2012, null],
        ['AUDI', 'A3 / A3 (8V) Sportback', 2012, null],
      ],
    );
  });

  it('counts a part number above any header as unlinked instead of guessing a make', () => {
    const parsed = parseWear(
      onPage(
        ['13.0460-1111.1 601111', header, '  1.6 TDI  81  05.15  13.0460-7294.2 607294'].join('\n'),
      ),
    );
    assert.equal(parsed.total, 2);
    assert.equal(parsed.unlinked, 1);
    assert.equal(parsed.rows.length, 1);
  });

  it('files only the number families the taxonomy has a category for', () => {
    assert.equal(categoryOfFamily('13.0460'), 'brake-pad');
    assert.equal(categoryOfFamily('24.0122'), 'brake-disc');
    assert.equal(categoryOfFamily('24.0325'), 'brake-disc');
    assert.equal(categoryOfFamily('24.0220'), 'brake-drum');
    assert.equal(categoryOfFamily('03.0137'), 'brake-shoe');
    // The catalogue prints them and the taxonomy has no type for them.
    assert.equal(categoryOfFamily('24.8190'), null);
    assert.equal(categoryOfFamily('24.0711'), null);
    // No answer yet: counted, not filed.
    assert.equal(categoryOfFamily('99.9999'), undefined);
  });

  it('leaves the wear indicator and the wheel-speed sensor out of the feeds', () => {
    const parsed = parseWear(onPage(page));
    const products = wearProducts(parsed.rows);
    assert.deepEqual(
      products.map((part) => [part.mpn, part.category]),
      [
        ['13.0460-7294.2', 'brake-pad'],
        ['24.0110-0356.1', 'brake-disc'],
      ],
    );
    assert.equal(wearClaims(parsed.rows).length, 2);
    const summary = summariseWear(parsed);
    assert.equal(summary.parts, 4);
    assert.equal(summary.filedParts, 2);
  });

  it('dates a claim by the row that prints the number, not by the series year', () => {
    // The header says the series starts in 2012; the pad row prints 05.15.
    const claims = wearClaims(parseWear(onPage(page)).rows);
    assert.deepEqual(
      claims.map((claim) => `${claim.sku} ${claim.modelYear}`),
      ['ATE-13.0460-7294.2 2015', 'ATE-24.0110-0356.1 2016'],
    );
  });

  it('flags a claim whose row year starts before the model series, instead of moving the year', () => {
    // Same rows, but the header says the series starts in 2020 and the rows print 2015 and 2016.
    // The catalogue states both, so the claim keeps the year the row prints and carries the conflict.
    const claims = wearClaims(parseWear(onPage(page.replace('(12-)', '(20-)'))).rows);
    assert.deepEqual(
      claims.map((claim) => [claim.sku, claim.modelYear, claim.year_conflict === true]),
      [
        ['ATE-13.0460-7294.2', 2015, true],
        ['ATE-24.0110-0356.1', 2016, true],
      ],
    );
    assert.match(
      claims[0]!.year_conflict_reason ?? '',
      /the row prints 2015, the model series starts 2020 \(printed page \d+\)/,
    );
  });

  it('reads a make printed on its own line, and counts a make it does not know', () => {
    const parsed = parseWear(
      onPage(
        [
          ' FIAT',
          '   PUNTO (05-)',
          '              1.2                48        01.05',
          '  1.4                57        01.05                     13.0460-1111.1 601111',
          ' BUGATTI EB110 (91-95)',
          '  3.4                          03.97 12.05              24.0111-2222.1 412222',
        ].join('\n'),
      ),
    );
    assert.deepEqual(
      parsed.rows.map((row) => [row.brand, row.model, row.engineYearFrom]),
      [['FIAT', 'PUNTO', 2005]],
    );
    assert.equal(parsed.unknownHeaders.length, 1, 'BUGATTI is not a make this file knows');
    assert.equal(parsed.unlinked, 1, 'its row is counted, not given to FIAT');
  });

  it('produces feeds the gate accepts', () => {
    const parsed = parseWear(onPage(page));
    const report = validatePartFeeds(wearProducts(parsed.rows), wearClaims(parsed.rows), {
      sourceKey: ATE_WEAR_PARTS.key,
      documentUrl: ATE_WEAR_PARTS.url,
      partNumber: /^\d{2}\.\d{4}-\d{4}\.\d$/,
    });
    assert.deepEqual(report.errors, []);
    assert.equal(report.products, 2);
  });
});
