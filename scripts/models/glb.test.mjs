import assert from 'node:assert/strict';
import test from 'node:test';
import { interiorNodesOf, watermarkHintsOf } from './glb.mjs';
import { roleOf } from '../../apps/web/scripts/asset-manifest-lib.mjs';

/**
 * Order 083: the gate and the manifest must answer "does this file have an interior?" the
 * same way. glb.mjs used to carry its own dictionary, which missed Int_, so the manifest
 * recorded an interior the gate then said was not there.
 */

test('the gate reads interiors through the manifest dictionary, not a second list', () => {
  const names = ['Int_Door_RR', 'MI_Dashboard1_0', 'toyota-corolla-ae92--iconic_int1_0'];
  assert.deepEqual(interiorNodesOf(names), names);
  assert.deepEqual(
    interiorNodesOf(names),
    names.filter((name) => roleOf(name) === 'interior'),
    'the gate and the manifest must agree on every name',
  );
});

test('a marque badge is part of the car, not a watermark', () => {
  const emblems = [
    'chevlogo',
    'Display_VW_Logo_AR',
    'MACANMI_Logo1',
    'logoenjin',
    'Carro_logos',
    'INT_Seat_Logo',
  ];
  assert.deepEqual(watermarkHintsOf(emblems), [], 'an emblem is not a watermark');
});

test('a mark laid over the render is still a watermark', () => {
  assert.deepEqual(watermarkHintsOf(['watermark_plane', 'credit_plate', 'site_stamp']), [
    'watermark_plane',
    'credit_plate',
    'site_stamp',
  ]);
});
