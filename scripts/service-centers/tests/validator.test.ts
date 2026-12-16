import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { EXPECTED_CENTERS, EXPECTED_VERIFIED, PLACEHOLDERS, VERIFIED_CENTERS } from '../centers.js';
import { validateCenters, validateDatabaseRows, type DatabaseCenterRow } from '../validator.js';

const dbRow = (over: Partial<DatabaseCenterRow> = {}): DatabaseCenterRow => ({
  name: 'Centre',
  market_code: 'EG',
  is_placeholder: false,
  source_id: '00000000-0000-0000-0000-000000000001',
  source_url: 'https://example.test/page',
  source_fetched_at: '2026-12-15',
  verification_status: 'verified',
  verified_at: '2026-12-15T00:00:00Z',
  verified_note: 'The page lists this centre with an address and a hotline.',
  address: 'Some street',
  phone: null,
  website: null,
  latitude: null,
  longitude: null,
  ...over,
});

describe('the service-centre list', () => {
  it('is exactly 100 rows: 10 verified and 90 placeholders', () => {
    const result = validateCenters(VERIFIED_CENTERS, PLACEHOLDERS);
    assert.deepEqual(result.errors, []);
    assert.equal(VERIFIED_CENTERS.length, EXPECTED_VERIFIED);
    assert.equal(VERIFIED_CENTERS.length + PLACEHOLDERS.length, EXPECTED_CENTERS);
  });

  it('refuses a verified centre with no way to reach it', () => {
    const broken = [
      { ...VERIFIED_CENTERS[0]!, address: null, phone: null, website: null },
      ...VERIFIED_CENTERS.slice(1),
    ];
    const result = validateCenters(broken, PLACEHOLDERS);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('at least one way to reach it')));
  });

  it('refuses a verified centre with an unregistered source', () => {
    const broken = [{ ...VERIFIED_CENTERS[0]!, sourceKey: 'a-blog' }, ...VERIFIED_CENTERS.slice(1)];
    const result = validateCenters(broken, PLACEHOLDERS);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('unregistered source')));
  });

  it('refuses a phone number the page does not print', () => {
    const broken = [{ ...VERIFIED_CENTERS[0]!, phone: '16551' }, ...VERIFIED_CENTERS.slice(1)];
    const result = validateCenters(broken, PLACEHOLDERS);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('is not what the page says')));
  });

  it('refuses a value with no sentence from the page behind it', () => {
    const first = VERIFIED_CENTERS[0]!;
    const broken = [
      { ...first, phone: '16550', pageStates: { ...first.pageStates, phone: null } },
      ...VERIFIED_CENTERS.slice(1),
    ];
    const result = validateCenters(broken, PLACEHOLDERS);
    assert.equal(result.ok, false);
    assert.ok(
      result.errors.some((error) => error.includes('has no sentence from the page behind it')),
    );
  });

  it("refuses a city the page does not name, and a website on another brand's host", () => {
    const first = VERIFIED_CENTERS[0]!;
    const withCity = [{ ...first, city: 'Alexandria' }, ...VERIFIED_CENTERS.slice(1)];
    assert.ok(
      validateCenters(withCity, PLACEHOLDERS).errors.some((error) =>
        error.includes('is not what the page says'),
      ),
    );

    const withWebsite = [
      { ...first, website: 'https://www.kia.com.eg/dealers' },
      ...VERIFIED_CENTERS.slice(1),
    ];
    assert.ok(
      validateCenters(withWebsite, PLACEHOLDERS).errors.some((error) =>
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

  it('writes every placeholder in Arabic and gives it nothing to contact', () => {
    for (const row of PLACEHOLDERS) {
      assert.match(row.nameAr, /\p{Script=Arabic}/u);
      assert.deepEqual(Object.keys(row).sort(), ['city', 'code', 'market', 'name', 'nameAr']);
    }
  });

  it('refuses a market that is not one of the three launch markets', () => {
    const broken = [{ ...VERIFIED_CENTERS[0]!, market: 'FR' }, ...VERIFIED_CENTERS.slice(1)];
    const result = validateCenters(broken, PLACEHOLDERS);
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((error) => error.includes('not a launch market')));
  });
});

describe('the rows that come back out of the table', () => {
  const rows = (): DatabaseCenterRow[] => [
    ...Array.from({ length: EXPECTED_VERIFIED }, () => dbRow()),
    ...Array.from({ length: EXPECTED_CENTERS - EXPECTED_VERIFIED }, (_, index) =>
      dbRow({
        name: `Placeholder ${index}`,
        is_placeholder: true,
        verification_status: 'unverified',
        verified_at: null,
        verified_note: null,
        address: null,
      }),
    ),
  ];

  it('accepts a table that holds what the seeder said it wrote', () => {
    assert.deepEqual(validateDatabaseRows(rows()).errors, []);
  });

  it('accepts the state the seeder writes before a reviewer approves', () => {
    const before = rows().map((row) =>
      row.is_placeholder ? row : { ...row, verification_status: 'in_review', verified_at: null },
    );
    assert.deepEqual(validateDatabaseRows(before, 0).errors, []);
    assert.ok(
      validateDatabaseRows(before, 10).errors.some((error) =>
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
    noNote[1] = { ...noNote[1]!, verified_note: null };
    assert.ok(
      validateDatabaseRows(noNote).errors.some((error) =>
        error.includes('no note saying what was read'),
      ),
    );
  });

  it('refuses a placeholder that carries contact data or claims verification', () => {
    const withPhone = rows();
    withPhone[EXPECTED_VERIFIED] = { ...withPhone[EXPECTED_VERIFIED]!, phone: '01000000000' };
    assert.ok(
      validateDatabaseRows(withPhone).errors.some((error) => error.includes('no contact data')),
    );

    const verifiedPlaceholder = rows();
    verifiedPlaceholder[EXPECTED_VERIFIED] = {
      ...verifiedPlaceholder[EXPECTED_VERIFIED]!,
      verification_status: 'verified',
    };
    assert.ok(
      validateDatabaseRows(verifiedPlaceholder).errors.some((error) =>
        error.includes('never verified'),
      ),
    );
  });
});
