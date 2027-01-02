/**
 * Dealer count approval gate (reviewer batch 2026-12-31).
 *
 * dealers.json holds 339 collected official-locator rows and none of them is
 * an approved dealer. The directory is off (FEATURES.DEALERS false), but
 * flipping it on must not re-publish «339 معرض في الدليل»: only rows a
 * reviewer explicitly marked `extra.approved: true` may render or be counted.
 * `verified_at` (read from an official locator) is not an approval.
 *
 * Run: node --test --experimental-strip-types apps/web/tests/dealers-approval-gate.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

test('approval comes only from the explicit extra.approved flag', () => {
  const lib = read('../src/lib/dealers.ts');
  assert.match(lib, /approved: row\.extra\?\.approved === true/);
  assert.doesNotMatch(lib, /approved:.*verified/);
  assert.match(lib, /export const APPROVED_DEALERS: Dealer\[\] = approvedDealers\(DEALERS\)/);
  const shared = read('../src/lib/dealers-shared.ts');
  assert.match(shared, /export function approvedDealers/);
  // Brands/cities derive from the approved set, not the collected rows.
  assert.match(shared, /approvedDealers\(dealers\)\.map\(\(d\) => d\.brand\)/);
  assert.match(shared, /approvedDealers\(dealers\)/);
  assert.doesNotMatch(shared, /from '@\/data\/dealers\.json'/);
});

test('the browser counts only approved rows, whatever it is handed', () => {
  const browser = read('../src/components/DealersBrowser.tsx');
  assert.match(browser, /approvedDealers\(dealers\)\.filter/);
  assert.match(browser, /results\.length/);
  assert.match(browser, /from '@\/lib\/dealers-shared'/);
  assert.doesNotMatch(browser, /from '@\/lib\/dealers'/);
});

test('the page hands the browser approved rows only', () => {
  const page = read('../src/app/[locale]/dealers/page.tsx');
  assert.match(page, /: APPROVED_DEALERS/);
  /* Demo rows are constructed in demo mode only, never from the
     collected records. */
  assert.match(page, /demoPreviewEnabled/);
  assert.doesNotMatch(page, /dealers=\{DEALERS\}/);
});

test('no collected row is approved today, so the publishable count is zero', () => {
  const rows = JSON.parse(read('../src/data/dealers.json')) as {
    extra?: { approved?: boolean } | null;
    verified_at: string | null;
  }[];
  assert.equal(rows.length, 339);
  assert.equal(rows.filter((r) => r.extra?.approved === true).length, 0);
  // Every row carries verified_at; that alone must never make it publishable.
  assert.equal(rows.filter((r) => r.verified_at).length, 339);
});
