// Unit tests for the currency formatting helpers.
// Run with: node --test --experimental-strip-types
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  currencyName,
  findCurrency,
  formatConversion,
  formatPrice,
  roundAmount,
} from '../src/lib/currency.ts';

const currencies = [
  { code: 'EGP', nameEn: 'Egyptian Pound', nameAr: 'جنيه مصري', symbol: 'ج.م', decimalPlaces: 2 },
  { code: 'SAR', nameEn: 'Saudi Riyal', nameAr: 'ريال سعودي', symbol: 'ر.س', decimalPlaces: 2 },
];

test('roundAmount rounds to the currency decimal places', () => {
  assert.equal(roundAmount(6.932100000000001, 2), 6.93);
  assert.equal(roundAmount(1050000.4, 0), 1050000);
  assert.equal(roundAmount(0.926923, 6), 0.926923);
});

test('roundAmount answers 0 for a figure that is not a number', () => {
  assert.equal(roundAmount(Number.NaN, 2), 0);
  assert.equal(roundAmount(Number.POSITIVE_INFINITY, 2), 0);
});

test('formatPrice groups the digits and prints the code after the amount', () => {
  assert.equal(formatPrice(1050000, 'EGP', 0), '1,050,000 EGP');
  assert.equal(formatPrice(6.93, 'SAR', 2), '6.93 SAR');
  assert.equal(formatPrice(6.9, 'SAR', 2), '6.90 SAR');
});

test('findCurrency ignores case and surrounding spaces', () => {
  assert.equal(findCurrency(currencies, ' egp ')?.code, 'EGP');
  assert.equal(findCurrency(currencies, 'gbp'), undefined);
});

test('currencyName follows the locale and is blank for a missing currency', () => {
  assert.equal(currencyName(currencies[0], 'ar'), 'جنيه مصري');
  assert.equal(currencyName(currencies[0], 'ar-EG'), 'جنيه مصري');
  assert.equal(currencyName(currencies[0], 'en'), 'Egyptian Pound');
  assert.equal(currencyName(undefined, 'en'), '');
});

test('formatConversion shows the rate behind a converted figure', () => {
  const result = {
    amount: 6.93,
    originalAmount: 100,
    from: 'EGP',
    to: 'SAR',
    rate: 0.069321,
    rateFetchedAt: '2026-12-14T00:02:31.000Z',
    rateSource: 'open.er-api.com',
  };
  assert.equal(formatConversion(result), '100 EGP = 6.93 SAR (rate 0.069321, open.er-api.com)');
});

test('formatConversion drops the rate when there is no source, as for a same-currency figure', () => {
  const result = {
    amount: 100,
    originalAmount: 100,
    from: 'EGP',
    to: 'EGP',
    rate: 1,
    rateFetchedAt: null,
    rateSource: null,
  };
  assert.equal(formatConversion(result), '100 EGP = 100.00 EGP');
});
