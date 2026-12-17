import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { EXPECTED_CENTERS, VERIFIED_CENTERS } from '../centers.js';
import { validateCenters, validateDatabaseRows, type DatabaseCenterRow } from '../validator.js';

const dbRow = (over: Partial<DatabaseCenterRow> = {}): DatabaseCenterRow => ({
  name: 'Centre',
  market_code: 'EG',
  is_placeholder: false,
  source_id: '00000000-0000-0000-0000-000000000001',
  source_url: 'https://example.test/page',
  source_fetched_at: '2026-12-16',
  verification_status: 'verified',
  verified_at: '2026-12-16T00:00:00Z',
  verified_note: 'The page lists this centre with an address and a hotline.',
  address: 'Some street',
  phone: null,
  website: null,
  latitude: null,
  longitude: null,
  ...over,
});

describe('the service-centre list', () => {
  it('is exactly the 43 centres read from the brands pages, and no placeholders', () => {
    const result = validateCenters(VERIFIED_CENTERS);
    assert.deepEqual(result.errors, []);
    assert.equal(VERIFIED_CENTERS.length, EXPECTED_CENTERS);
    assert.equal(EXPECTED_CENTERS, 43);
  });

  it('refuses a centre with no way to reach it', () => {
    const broken = [
      { ...VERIFIED_CENTERS[0]!, address: null, phone: null, website: null },
      ...VERIFIED_CENTERS.slice(1),
    ];
    const result = validateCenters(broken);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('at least one way to reach it')));
  });

  it('refuses a centre with an unregistered source', () => {
    const broken = [{ ...VERIFIED_CENTERS[0]!, sourceKey: 'a-blog' }, ...VERIFIED_CENTERS.slice(1)];
    const result = validateCenters(broken);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('unregistered source')));
  });

  it('refuses a phone number the page does not print', () => {
    const broken = [{ ...VERIFIED_CENTERS[0]!, phone: '16551' }, ...VERIFIED_CENTERS.slice(1)];
    const result = validateCenters(broken);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('is not what the page says')));
  });

  it('refuses a value with no sentence from the page behind it', () => {
    const first = VERIFIED_CENTERS[0]!;
    const broken = [
      { ...first, phone: '16550', pageStates: { ...first.pageStates, phone: null } },
      ...VERIFIED_CENTERS.slice(1),
    ];
    const result = validateCenters(broken);
    assert.equal(result.ok, false);
    assert.ok(
      result.errors.some((error) => error.includes('has no sentence from the page behind it')),
    );
  });

  it("refuses a city the page does not name, and a website on another brand's host", () => {
    const first = VERIFIED_CENTERS[0]!;
    const withCity = [{ ...first, city: 'Alexandria' }, ...VERIFIED_CENTERS.slice(1)];
    assert.ok(
      validateCenters(withCity).errors.some((error) => error.includes('is not what the page says')),
    );

    const withWebsite = [
      { ...first, website: 'https://www.kia.com.eg/dealers' },
      ...VERIFIED_CENTERS.slice(1),
    ];
    assert.ok(
      validateCenters(withWebsite).errors.some((error) =>
        error.includes('is not on the page it was read from'),
      ),
    );
  });

  it('leaves a field null where the page says nothing, instead of filling it in', () => {
    const blank = VERIFIED_CENTERS.filter((row) => row.city === null || row.phone === null);
    assert.ok(blank.length > 0, 'expected at least one centre the pages do not fully state');
    for (const row of blank) {
      assert.equal(row.city, row.pageStates.city === null ? null : row.city);
      assert.equal(row.phone, row.pageStates.phone === null ? null : row.phone);
    }
  });
});

describe('the rows that come back out of the table', () => {
  const rows = (): DatabaseCenterRow[] =>
    Array.from({ length: EXPECTED_CENTERS }, (_, index) =>
      dbRow({ name: `Centre ${index}`, verification_status: 'in_review', verified_at: null }),
    );

  it('accepts a table that holds what the seeder said it wrote', () => {
    assert.deepEqual(validateDatabaseRows(rows()).errors, []);
  });

  it('accepts the state the seeder writes before a reviewer approves', () => {
    assert.deepEqual(validateDatabaseRows(rows(), 0).errors, []);
    assert.ok(
      validateDatabaseRows(rows(), 10).errors.some((error) =>
        error.includes('expected 10 verified'),
      ),
    );
  });

  it('refuses a row with no source, and a verified row with no note', () => {
    const missingSource = rows();
    missingSource[0] = { ...missingSource[0]!, source_id: null };
    assert.ok(
      validateDatabaseRows(missingSource).errors.some((error) => error.includes('no source_id')),
    );

    const noNote = rows();
    noNote[1] = { ...noNote[1]!, verification_status: 'verified', verified_note: null };
    assert.ok(
      validateDatabaseRows(noNote, 1).errors.some((error) =>
        error.includes('no note saying what was read'),
      ),
    );
  });

  it('refuses a table that still holds a placeholder row', () => {
    const withPlaceholder = [...rows(), dbRow({ name: 'عنصر نائب', is_placeholder: true })];
    assert.ok(
      validateDatabaseRows(withPlaceholder).errors.some((error) =>
        error.includes('a placeholder row was written'),
      ),
    );
  });
});
