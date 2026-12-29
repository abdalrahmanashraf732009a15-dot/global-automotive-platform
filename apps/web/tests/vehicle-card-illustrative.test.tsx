import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { VehicleCard } from '../src/components/VehicleCard.tsx';
import { toCatalogueItem } from '../src/lib/catalogue-item.ts';
import type { VehicleSummary } from '../src/lib/api.ts';
import type { DisplayState } from '../src/lib/image-display.ts';

/* The app compiles JSX with `jsx: preserve` and lets Next's compiler finish the
   job; this runner stops before that step, so the classic runtime looks for a
   global React. One line here supplies it, and the component renders exactly as
   the app compiles it. */
(globalThis as { React?: unknown }).React = React;

/**
 * The card, as a visitor gets it: one catalogue row from GET /vehicles, the
 * display records the page hands down, and the markup the card prints.
 *
 * The picture on a card is decided in three places and this test walks all
 * three, because a helper on its own proves nothing about what a visitor sees:
 *   1. the API row says which licence the picture carries (`imageIllustrative`),
 *   2. the page's display records say whether that file may be shown,
 *   3. the card prints the picture and, for an illustration, the line that says so.
 */

/** Every message key the card can reach, answered with its own name. */
function messages(): Record<string, unknown> {
  const namespace = new Proxy({}, { get: (_t, key) => String(key) });
  return new Proxy(
    {},
    {
      get: () => namespace,
      has: () => true,
      ownKeys: () => [],
      getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true, value: namespace }),
    },
  );
}

function row(overrides: Partial<VehicleSummary> = {}): VehicleSummary {
  return {
    id: 'car-1001',
    make: 'تويوتا',
    model: 'كورولا',
    trim: null,
    year: 2024,
    bodyStyle: 'sedan',
    segment: null,
    fuelType: null,
    transmissionType: null,
    powerHp: null,
    torqueNm: null,
    displacementCc: null,
    seats: null,
    doors: null,
    topSpeedKmh: null,
    acceleration0To100: null,
    imageKey: null,
    imageAlt: null,
    imageIllustrative: false,
    ...overrides,
  } as VehicleSummary;
}

/** A record that passes every condition the gate asks for. */
function record(licence: string, status = 'displayed'): DisplayState[string] {
  return {
    display_status: status,
    licence,
    reason: `the ${licence} licence record was read and accepted on 2026-12-29`,
    verified_by: 'reviewer',
    verified_at: '2026-12-29T00:00:00Z',
  };
}

function card(summary: VehicleSummary, display: DisplayState): string {
  const item = toCatalogueItem(summary, display);
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="ar" messages={messages() as never}>
      <VehicleCard locale="ar" item={item} displayed />
    </NextIntlClientProvider>,
  );
}

test('a delivered catalogue picture with a displayed record reaches the card', () => {
  const display: DisplayState = { 'cars-catalogue-1001': record('PROJECT-GENERATED') };
  const html = card(row({ imageKey: '/cars/1001.jpg', imageIllustrative: true }), display);
  assert.match(html, /\/cars\/840\/1001\.jpg/);
  assert.ok(!html.includes('vphoto-missing'));
});

test('an illustration says so on the card', () => {
  const display: DisplayState = { 'cars-catalogue-1001': record('PROJECT-GENERATED') };
  const html = card(row({ imageKey: '/cars/1001.jpg', imageIllustrative: true }), display);
  assert.match(html, /<p class="vc-illustrative">/);
});

test('a photograph of the owner batch carries no illustration line', () => {
  const display: DisplayState = { 'cars-pass-images': record('OWNER-GENERATED') };
  const html = card(row({ imageKey: '/cars/image-00dc7a49.jpg', imageIllustrative: false }), display);
  assert.match(html, /\/cars\/840\/image-00dc7a49\.jpg/);
  assert.ok(!html.includes('vc-illustrative'));
});

test('a withheld record shows the placeholder even when the row names a file', () => {
  const display: DisplayState = { 'cars-catalogue-1001': record('PROJECT-GENERATED', 'not_displayed') };
  const html = card(row({ imageKey: '/cars/1001.jpg', imageIllustrative: true }), display);
  assert.ok(!html.includes('/cars/840/1001.jpg'));
  assert.ok(html.includes('vphoto-missing'));
  assert.ok(html.includes('vphoto-missing'));
});

test('a record that is missing altogether shows the placeholder', () => {
  const html = card(row({ imageKey: '/cars/1001.jpg', imageIllustrative: true }), {});
  assert.ok(!html.includes('/cars/840/1001.jpg'));
  assert.ok(html.includes('vphoto-missing'));
});

test('a row whose file does not exist shows the placeholder', () => {
  const display: DisplayState = { 'cars-catalogue-999999': record('PROJECT-GENERATED') };
  const html = card(row({ imageKey: '/cars/999999.jpg', imageIllustrative: true }), display);
  assert.ok(!html.includes('/cars/840/999999.jpg'));
  assert.ok(html.includes('vphoto-missing'));
});

test('a displayed record with no licence family shows the placeholder', () => {
  const display: DisplayState = { 'cars-catalogue-1001': record('All Rights Reserved') };
  const html = card(row({ imageKey: '/cars/1001.jpg', imageIllustrative: true }), display);
  assert.ok(!html.includes('/cars/840/1001.jpg'));
  assert.ok(html.includes('vphoto-missing'));
});

test('the illustration line follows the API field, not the licence in the display record', () => {
  const display: DisplayState = { 'cars-catalogue-1001': record('PROJECT-GENERATED') };
  const withoutFlag = card(row({ imageKey: '/cars/1001.jpg', imageIllustrative: false }), display);
  assert.match(withoutFlag, /\/cars\/840\/1001\.jpg/);
  assert.ok(!withoutFlag.includes('vc-illustrative'));
});
