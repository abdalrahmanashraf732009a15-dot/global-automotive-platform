/**
 * The compare board's details actually reach it.
 *
 * The board was handed an identity label and year/trim/body fields and never
 * drew that section; its clear label travelled and was never drawn; and the
 * cylinders/dimensions rows could never print because the catalogue mapper
 * dropped those figures (and the list answer did not carry dimensions at
 * all). These tests pin the mapper's half directly and the board's half by
 * source, the way the catalogue retry test pins its page.
 *
 * Run: node --conditions=react-server --import tsx --test apps/web/tests/compare-details.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { toCatalogueItem } from '../src/lib/catalogue-item.ts';
import { loadCompareDetails, parseCompareDetailsParams } from '../src/lib/compare-item.ts';
import type { VehicleSummary } from '../src/lib/api.ts';

const summary = (patch: Partial<VehicleSummary>): VehicleSummary =>
  ({
    id: 'car-1',
    make: 'Toyota',
    makeSlug: 'toyota',
    model: 'Corolla',
    modelSlug: 'corolla',
    year: 2024,
    trim: null,
    bodyStyle: 'sedan',
    contentLevel: 1,
    verificationStatus: 'verified',
    ...patch,
  }) as VehicleSummary;

test('the mapper carries cylinders and dimensions to the compare board', () => {
  const card = toCatalogueItem(
    summary({ cylinders: 4, lengthMm: 4630, widthMm: 1780, heightMm: 1435, wheelbaseMm: 2700 }),
    {},
  );
  assert.equal(card.cylinders, 4);
  assert.equal(card.lengthMm, 4630);
  assert.equal(card.widthMm, 1780);
  assert.equal(card.heightMm, 1435);
  assert.equal(card.wheelbaseMm, 2700);
});

test('an unstated figure stays null, never a zero', () => {
  const card = toCatalogueItem(summary({}), {});
  assert.equal(card.cylinders, null);
  assert.equal(card.lengthMm, null);
  assert.equal(card.wheelbaseMm, null);
});

test('the board draws its identity section, its clear button and the no-differences state', () => {
  const board = readFileSync(
    new URL('../src/components/CompareBoard.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(
    board.includes("(['identity', 'engine', 'dimensions'] as const)"),
    'identity rows are rendered, not built and dropped',
  );
  assert.ok(board.includes('onClick={clear}'), 'the clear label is a working button');
  assert.ok(board.includes('labels.noDifferences'), 'differences-only over agreeing cars says so');
});

test('the car page states displacement and cylinders and invents no similar row', () => {
  const page = readFileSync(
    new URL('../src/app/[locale]/cars/[id]/page.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(page.includes("t('displacement')"), 'engine size reaches the performance tab');
  assert.ok(page.includes("t('cylinders')"), 'cylinder count reaches the performance tab');
  assert.ok(
    page.includes('car.body ? queryVehicles({ body:'),
    'no stated body means no unrelated cars under a similar heading',
  );
});

test('search and compare count/state messages exist in both locales', () => {
  for (const locale of ['ar', 'en']) {
    const messages = JSON.parse(
      readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8'),
    ) as {
      search: Record<string, string>;
      compare: Record<string, string>;
    };
    for (const key of ['countZero', 'countOne', 'countTwo', 'countFew', 'countMany', 'count']) {
      assert.equal(typeof messages.search[key], 'string', `${locale} search.${key}`);
    }
    assert.equal(
      typeof messages.compare.noDifferences,
      'string',
      `${locale} compare.noDifferences`,
    );
  }
});

test('the mapper carries the whole summary to the compare board', () => {
  const card = toCatalogueItem(
    summary({
      engineName: '2.0 TSI',
      powerKw: 180,
      transmissionGears: 7,
      drivetrainName: 'FWD',
      seats: 5,
      doors: 4,
      topSpeedKmh: 250,
      fuelType: 'petrol',
      transmissionType: 'automatic',
      acceleration0To100: 6.5,
    }),
    {},
  );
  assert.equal(card.engineName, '2.0 TSI');
  assert.equal(card.powerKw, 180);
  assert.equal(card.transmissionGears, 7);
  assert.equal(card.drivetrain, 'FWD');
  assert.equal(card.seats, 5);
  assert.equal(card.doors, 4);
  assert.equal(card.topSpeedKmh, 250);
  const empty = toCatalogueItem(summary({}), {});
  assert.equal(empty.powerKw, null);
  assert.equal(empty.seats, null);
  assert.equal(empty.topSpeedKmh, null);
});

test('the board marks the quickest 0-100 best, and the page localizes enum values', () => {
  const board = readFileSync(
    new URL('../src/components/CompareBoard.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(board.includes('LOWER_IS_BETTER'), 'a smaller 0-100 time can win');
  assert.ok(board.includes('Math.min(...numbers)'), 'the minimum, not the maximum, is best');
  const page = readFileSync(
    new URL('../src/app/[locale]/cars/compare/page.tsx', import.meta.url),
    'utf8',
  );
  for (const key of ['zeroToHundred', 'topSpeedKmh', 'seats', 'doors', 'segment']) {
    assert.ok(page.includes(`key: '${key}'`), `compare field ${key} is handed to the board`);
  }
  const shared = readFileSync(new URL('../src/lib/compare-item.ts', import.meta.url), 'utf8');
  assert.ok(shared.includes("specText('fuel'"), 'fuel prints its approved label');
  assert.ok(shared.includes("specText('drive'"), 'drivetrain prints its approved label');
  assert.ok(page.includes('loadCompareDetails('), 'the page uses the shared builder');
});

test('the car page states the whole detail record, not a subset', () => {
  const page = readFileSync(
    new URL('../src/app/[locale]/cars/[id]/page.tsx', import.meta.url),
    'utf8',
  );
  for (const key of [
    'engineLayout',
    'aspiration',
    'powerKw',
    'maxRpm',
    'emissions',
    'gears',
    'cargo',
    'fuelTank',
    'segment',
  ]) {
    assert.ok(page.includes(`t('${key}')`), `car page row ${key}`);
  }
  for (const locale of ['ar', 'en']) {
    const messages = JSON.parse(
      readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8'),
    ) as { car: Record<string, string>; search: Record<string, string> };
    for (const key of ['engineLayout', 'aspiration', 'powerKw', 'cargo', 'fuelTank', 'segment']) {
      assert.equal(typeof messages.car[key], 'string', `${locale} car.${key}`);
    }
    assert.equal(typeof messages.search.yearFrom, 'string', `${locale} search.yearFrom`);
    assert.equal(typeof messages.search.yearTo, 'string', `${locale} search.yearTo`);
  }
});

const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';
const UUID_C = '33333333-3333-4333-8333-333333333333';

test('compare-details params accept 1-4 uuids in ar/en and reject the rest', () => {
  assert.deepEqual(
    parseCompareDetailsParams(new URLSearchParams(`locale=ar&ids=${UUID_A},${UUID_B}`)),
    { locale: 'ar', ids: [UUID_A, UUID_B] },
  );
  assert.deepEqual(
    parseCompareDetailsParams(new URLSearchParams(`locale=en&ids=${UUID_A},${UUID_A}`)),
    { locale: 'en', ids: [UUID_A] },
    'duplicates fold, order kept',
  );
  for (const query of [
    `ids=${UUID_A}`,
    `locale=fr&ids=${UUID_A}`,
    'locale=ar',
    'locale=ar&ids=',
    'locale=ar&ids=not-a-uuid',
    `locale=ar&ids=${UUID_A},`,
    `locale=ar&ids=${[UUID_A, UUID_B, UUID_C, UUID_A, UUID_B].join(',')}`,
  ]) {
    assert.equal(parseCompareDetailsParams(new URLSearchParams(query)), null, query);
  }
});

test('compare details answer in request order with dead ids named missing', async () => {
  const byId: Record<string, VehicleSummary> = {
    [UUID_A]: summary({ id: UUID_A, make: 'Toyota', model: 'Corolla', fuelType: 'petrol' }),
    [UUID_C]: summary({ id: UUID_C, make: 'Honda', model: 'Civic', fuelType: 'petrol' }),
  };
  const answer = await loadCompareDetails([UUID_C, UUID_B, UUID_A], {
    locale: 'en',
    display: {},
    translate: (key) => `label:${key}`,
    fetchVehicle: async (id) => byId[id] ?? null,
  });
  assert.deepEqual(
    answer.items.map((item) => item.id),
    [UUID_C, UUID_A],
    'items follow the request, not catalogue order',
  );
  assert.deepEqual(answer.missing, [UUID_B]);
  assert.equal(answer.items[0].fuelType, 'label:spec_fuel_petrol', 'enum values localized');
  assert.ok(!('image' in answer.items[0]), 'card-only fields stripped');
  assert.ok(!('trim' in answer.items[0]), 'null fields stripped');
});

test('an upstream failure rejects instead of naming the car missing', async () => {
  await assert.rejects(
    loadCompareDetails([UUID_A, UUID_B], {
      locale: 'ar',
      display: {},
      translate: (key) => key,
      fetchVehicle: async (id) => {
        if (id === UUID_B) throw new Error('API down');
        return summary({ id });
      },
    }),
    /API down/,
  );
});

test('the details route maps malformed to 400 and upstream failure to 502, uncached', () => {
  const route = readFileSync(
    new URL('../src/app/api/compare/details/route.ts', import.meta.url),
    'utf8',
  );
  assert.ok(route.includes("code: 'INVALID_IDS'"), '400 code');
  assert.ok(route.includes('status: 400'), '400 status');
  assert.ok(route.includes("code: 'COMPARE_DETAILS_UNAVAILABLE'"), '502 code');
  assert.ok(route.includes('status: 502'), '502 status');
  assert.equal(
    route.split("'Cache-Control': 'no-store'").length - 1,
    3,
    'every answer is no-store',
  );
});

test('the page sends a thin picker and the board fetches only missing details', () => {
  const page = readFileSync(
    new URL('../src/app/[locale]/cars/compare/page.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(
    page.includes('picker={boardPicker}'),
    'thin picker (plus any beyond-cap requested rows) crosses to the browser',
  );
  assert.ok(page.includes('initialItems={initialItems}'), 'address cars arrive rendered');
  assert.ok(page.includes('hasInitialIds={ids !== undefined}'), 'dead ?ids= still counts');
  assert.ok(!page.includes('items={items}'), 'the whole catalogue no longer crosses');
  const board = readFileSync(
    new URL('../src/components/CompareBoard.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(board.includes('/api/compare/details?locale='), 'board asks the endpoint');
  assert.ok(board.includes('labels.detailsLoading'), 'loading state on the slot');
  assert.ok(board.includes('labels.detailsError'), 'error state on the slot');
  assert.ok(board.includes('retryDetails(id)'), 'retry on the slot');
  assert.ok(board.includes("traySeed.current = ids.length ? 'seeded' : 'empty'"), 'empty seed');
  assert.ok(
    board.includes("window.sessionStorage.removeItem('vision:compare-tray')"),
    'an empty selection clears the stored tray',
  );
  for (const locale of ['ar', 'en']) {
    const messages = JSON.parse(
      readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8'),
    ) as { compare: Record<string, string> };
    for (const key of ['detailsLoading', 'detailsError', 'detailsRetry']) {
      assert.equal(typeof messages.compare[key], 'string', `${locale} compare.${key}`);
    }
  }
});

test('search suggestions retry after failure and the search page loads them lazily', () => {
  const header = readFileSync(
    new URL('../src/components/HeaderSearch.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(
    header.split('loadedRef.current = false').length - 1 >= 2,
    'a failed header load retries on the next open, not only after an abort',
  );
  const autocomplete = readFileSync(
    new URL('../src/components/SearchAutocomplete.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(autocomplete.includes("allowRetry && lazyState === 'failed'"), 'focus retries');
  assert.ok(autocomplete.includes('loadLazySuggestions(true)'), 'focus/open passes retry');
  const search = readFileSync(
    new URL('../src/app/[locale]/search/page.tsx', import.meta.url),
    'utf8',
  );
  assert.ok(search.includes('lazySuggestionsUrl="/api/search/suggestions"'), 'lazy like home');
  assert.ok(search.includes('suggestions={[]}'), 'no inline makes/models');
});

test('a shared ?ids= car past the picker cap is seeded, not silently dropped', () => {
  const page = readFileSync(
    new URL('../src/app/[locale]/cars/compare/page.tsx', import.meta.url),
    'utf8',
  );
  /* The requested ids are looked up by id through the details server
     function, never filtered against the capped picker first. */
  assert.ok(page.includes('const requestedIds = parseCompareIds(ids);'), 'unfiltered request');
  assert.ok(
    !/parseCompareIds\(\s*ids,\s*picker/.test(page),
    'requested ids are not filtered by the picker slice',
  );
  assert.ok(page.includes('loadCompareDetails(requestedIds'), 'details fetched by id');
  /* A car past the cap gets a picker row from its fetched details (the board
     only seeds ids its picker knows), and the board receives those rows. */
  assert.ok(page.includes('extraPicker.push(row)'), 'beyond-cap picker row built');
  assert.ok(page.includes('picker={boardPicker}'), 'board receives the extra rows');
  assert.ok(
    page.includes('initialPicked = answer.items.map((item) => item.id)'),
    'only cars the catalogue carries are seeded',
  );
});
