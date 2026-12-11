// Unit tests for the ?make= and ?market= filters behind the cars list.
// Run with: node --test --experimental-strip-types
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterByMake,
  filterByMarket,
  normalizeMarket,
  resolveMarketFilter,
} from '../src/lib/car-filter.ts';

const cars = [
  { id: '1', make: 'Honda', model: 'Civic' },
  { id: '2', make: 'Toyota', model: 'Corolla' },
  { id: '3', make: 'Honda', model: 'Accord' },
];

test('no filter means every car', () => {
  assert.deepEqual(
    filterByMake(cars, null).map((c) => c.id),
    ['1', '2', '3'],
  );
  assert.deepEqual(
    filterByMake(cars, '').map((c) => c.id),
    ['1', '2', '3'],
  );
});

test('a make keeps only that make, case-insensitively on the vehicle side', () => {
  assert.deepEqual(
    filterByMake(cars, 'honda').map((c) => c.id),
    ['1', '3'],
  );
});

test('a make with no cars is an empty list, not every car', () => {
  assert.deepEqual(filterByMake(cars, 'ferrari'), []);
});

test('the input array is not mutated', () => {
  const before = cars.map((c) => c.id);
  filterByMake(cars, 'honda');
  assert.deepEqual(
    cars.map((c) => c.id),
    before,
  );
});

test('a documented market code is accepted in any case and with padding', () => {
  assert.equal(normalizeMarket('EG'), 'EG');
  assert.equal(normalizeMarket('eg'), 'EG');
  assert.equal(normalizeMarket('eG'), 'EG');
  assert.equal(normalizeMarket(' eg '), 'EG');
  assert.equal(normalizeMarket('sa'), 'SA');
  assert.equal(normalizeMarket('Ae'), 'AE');
  assert.equal(normalizeMarket('om'), 'OM');
});

test('a value that is not a documented market code is not a filter', () => {
  assert.equal(normalizeMarket('xx'), undefined);
  assert.equal(normalizeMarket(undefined), undefined);
  assert.equal(normalizeMarket(''), undefined);
  assert.equal(normalizeMarket('   '), undefined);
  assert.equal(normalizeMarket('all'), undefined);
  assert.equal(normalizeMarket('EGY'), undefined);
});

test('a lower-case ?market= value still finds that market\u2019s cars', () => {
  const rows = [
    { id: '1', market: 'EG' },
    { id: '2', market: 'SA' },
  ];
  const code = normalizeMarket('eg');
  assert.deepEqual(
    rows.filter((r) => normalizeMarket(r.market) === code).map((r) => r.id),
    ['1'],
  );
});

test('every documented code resolves to itself, whatever case or padding it arrived in', () => {
  for (const raw of ['EG', 'eg', 'eG', ' eg ', 'SA', 'sa', 'Ae', 'ae', 'om', 'OM', 'om\t']) {
    const filter = resolveMarketFilter(raw);
    assert.equal(filter.invalid, false, `${JSON.stringify(raw)} is a market, not a bad value`);
    assert.equal(filter.code, normalizeMarket(raw));
    assert.notEqual(filter.code, undefined);
  }
});

test('a value that is not a code is not a filter, and only that value is flagged', () => {
  for (const raw of ['xx', 'all', 'EGY', 'e', '1', 'EG SA']) {
    assert.deepEqual(resolveMarketFilter(raw), { code: undefined, invalid: true }, raw);
  }
  /* No value at all is no filter either, and it is not a mistake the page should
     announce: /cars and /cars?market= both mean "every market", quietly. */
  for (const raw of ['', '   ', '\t', undefined, null]) {
    assert.deepEqual(resolveMarketFilter(raw), { code: undefined, invalid: false }, String(raw));
  }
});

test('the market filter keeps one market, and every row when there is no code', () => {
  const rows = [
    { id: 'eg-1', market: 'EG' },
    { id: 'sa-1', market: 'SA' },
    { id: 'eg-2', market: 'eg' },
    { id: 'ae-1', market: 'AE' },
  ];
  assert.deepEqual(
    filterByMarket(rows, 'EG').map((r) => r.id),
    ['eg-1', 'eg-2'],
  );
  assert.deepEqual(
    filterByMarket(rows, undefined).map((r) => r.id),
    ['eg-1', 'sa-1', 'eg-2', 'ae-1'],
  );
  const before = rows.map((r) => r.id);
  filterByMarket(rows, 'SA');
  assert.deepEqual(
    rows.map((r) => r.id),
    before,
  );
});

/* The three states the catalogue page has to answer, read the way the page reads them:
   from the address, through URLSearchParams. `ids` is the list a visitor sees and `notice`
   is whether the "showing every market" banner is printed. */
const catalogue = [
  { id: 'eg-1', market: 'EG' },
  { id: 'sa-1', market: 'SA' },
  { id: 'ae-1', market: 'AE' },
];
const everyId = ['eg-1', 'sa-1', 'ae-1'];
const SEARCH_PARAMS_CASES = [
  {
    params: '?market=xx',
    ids: everyId,
    notice: true,
    why: 'unknown market: every market, and say so',
  },
  { params: '?market=eg', ids: ['eg-1'], notice: false, why: 'a market: that market, quietly' },
  { params: '', ids: everyId, notice: false, why: 'no market: every market, quietly' },
  { params: '?market=', ids: everyId, notice: false, why: 'empty market: every market, quietly' },
  {
    params: '?market=%20%20',
    ids: everyId,
    notice: false,
    why: 'blank market: every market, quietly',
  },
  { params: '?market=EG', ids: ['eg-1'], notice: false, why: 'the code in capitals' },
  {
    params: '?market=EGY',
    ids: everyId,
    notice: true,
    why: 'a country code that is not a market code',
  },
  {
    params: '?market=all',
    ids: everyId,
    notice: true,
    why: 'ALL is not a market the catalogue carries',
  },
  {
    params: '?make=toyota&market=sa',
    ids: ['sa-1'],
    notice: false,
    why: 'a market next to another filter',
  },
  {
    params: '?make=toyota&market=zz',
    ids: everyId,
    notice: true,
    why: 'another filter does not hide a bad market',
  },
  {
    params: '?market=eg&market=xx',
    ids: ['eg-1'],
    notice: false,
    why: 'a repeated parameter keeps its first value, as URLSearchParams reads it',
  },
];

for (const c of SEARCH_PARAMS_CASES) {
  test(`search params ${c.params || '(none)'}: ${c.why}`, () => {
    const params = new URLSearchParams(c.params);
    const filter = resolveMarketFilter(params.get('market'));
    assert.deepEqual(
      filterByMarket(catalogue, filter.code).map((r) => r.id),
      c.ids,
    );
    assert.equal(filter.invalid, c.notice);
  });
}

test('the same value is read the same way from every position in the address', () => {
  for (const params of ['?market=eg', '?q=&market=eg', '?market=eg&make=', '?page=2&market=eg']) {
    assert.equal(resolveMarketFilter(new URLSearchParams(params).get('market')).code, 'EG', params);
  }
});
