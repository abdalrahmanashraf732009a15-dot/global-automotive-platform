import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { CENTER_SOURCES, EXPECTED_CENTERS, VERIFIED_CENTERS, evidenceFor } from '../centers.js';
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
  it('contains 100 distinct sourced physical sites in Egypt, with no placeholders', () => {
    const result = validateCenters(VERIFIED_CENTERS);
    assert.deepEqual(result.errors, []);
    assert.equal(VERIFIED_CENTERS.length, EXPECTED_CENTERS);
    assert.equal(EXPECTED_CENTERS, 100);
    assert.ok(VERIFIED_CENTERS.every((row) => row.market === 'EG'));
    assert.ok(VERIFIED_CENTERS.every((row) => !('isPlaceholder' in row)));
    assert.ok(VERIFIED_CENTERS.every((row) => evidenceFor(row, 'name')?.quote));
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
      {
        ...first,
        phone: '16550',
        pageStates: { ...first.pageStates, phone: null },
        fieldSources: { ...first.fieldSources, phone: undefined },
      },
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

  it('requires a reason for every missing field and a registry entry for nonempty hours evidence', () => {
    let missing = 0;
    for (const row of VERIFIED_CENTERS) {
      for (const field of ['city', 'phone', 'address', 'openingHours'] as const) {
        const evidence = evidenceFor(row, field);
        if (row[field] === null) {
          missing += 1;
          assert.equal(evidence, null);
          assert.ok(row.unavailable[field]);
        } else {
          assert.ok(evidence);
          assert.ok(CENTER_SOURCES[evidence.sourceKey]?.url);
          assert.equal(row.unavailable[field], undefined);
        }
      }
    }
    assert.ok(missing > 0);
  });

  it('rejects unsupported opening hours, made-up retrieval dates, and duplicate addresses', () => {
    const [first, second, ...rest] = VERIFIED_CENTERS;
    assert.ok(first && second && first.address);
    const invalid = {
      ...first,
      fetchedAt: '2026-02-31',
      openingHours: '24/7',
      openingHoursScope: 'service' as const,
    };
    const duplicate = {
      ...second,
      address: first.address.toUpperCase(),
      fieldSources: { ...second.fieldSources, address: undefined },
      pageStates: { ...second.pageStates, address: first.address },
    };
    const { errors } = validateCenters([invalid, duplicate, ...rest]);
    assert.ok(errors.some((e) => e.includes('invalid retrieval date')));
    assert.ok(errors.some((e) => e.includes('openingHours "24/7" has no sentence')));
    assert.ok(errors.some((e) => e.includes('duplicate normalized address')));
  });

  it('rejects Arabic values that mix Latin letters, or carry no Arabic source', () => {
    const [first, ...rest] = VERIFIED_CENTERS;
    assert.ok(first);
    const latinCity = { ...first, cityAr: 'القاهرة New Cairo' };
    const unsourced = {
      ...first,
      cityAr: 'القاهرة',
      fieldSources: { ...first.fieldSources, cityAr: undefined },
    };
    const latinName = { ...first, nameAr: 'مركز خدمة Kia' };
    const { errors } = validateCenters([latinCity, unsourced, latinName, ...rest]);
    assert.ok(errors.some((e) => e.includes('cityAr') && e.includes('mixes Latin letters')));
    assert.ok(errors.some((e) => e.includes('cityAr') && e.includes('no Arabic source')));
    assert.ok(errors.some((e) => e.includes('nameAr') && e.includes('mixes Latin letters')));
  });

  it('gives every filled Arabic city a registered Arabic page', () => {
    const filled = VERIFIED_CENTERS.filter((row) => (row.cityAr ?? null) !== null);
    assert.ok(filled.length >= 90, `only ${filled.length} rows carry an Arabic city`);
    for (const row of filled) {
      const evidence = evidenceFor(row, 'cityAr');
      assert.ok(evidence, `${row.name} has an Arabic city with no source`);
      assert.equal(CENTER_SOURCES[evidence.sourceKey]?.type, 'city_reference');
      assert.ok(CENTER_SOURCES[evidence.sourceKey]?.url);
    }
    assert.equal(VERIFIED_CENTERS.filter((row) => /[A-Za-z]/.test(row.cityAr ?? '')).length, 0);
  });

  it('counts a shared Kia / Renault workshop once, with both supported brands', () => {
    const row = VERIFIED_CENTERS.find(({ name }) => name === 'Kia Service Center - Mokattam');
    assert.deepEqual(row?.brands, ['Kia', 'Renault']);
    assert.equal(VERIFIED_CENTERS.filter(({ name }) => /mokat+am/i.test(name)).length, 1);
    assert.equal(CENTER_SOURCES[row?.brandEvidence.Renault?.sourceKey ?? '']?.type, 'google_maps');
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
