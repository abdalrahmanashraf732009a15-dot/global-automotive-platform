import { expect, test } from '@playwright/test';
import { chooseInitialLod, type DeviceHints, type LodLevel } from '../src/lib/lod-policy';

/**
 * Unit tests for the adaptive LOD policy, over a table of inputs.
 * THRESHOLDS ARE PROPOSED (see src/lib/lod-policy.ts).
 */
const CASES: [string, DeviceHints, LodLevel][] = [
  ['browser reports nothing -> safe default LOD2', {}, 2],
  [
    'saveData wins over strong hardware',
    { saveData: true, deviceMemory: 16, hardwareConcurrency: 16, effectiveType: '4g' },
    2,
  ],
  ['slow-2g always LOD2', { effectiveType: 'slow-2g', deviceMemory: 8, hardwareConcurrency: 8 }, 2],
  ['2g always LOD2', { effectiveType: '2g', deviceMemory: 8, hardwareConcurrency: 8 }, 2],
  ['3g stays LOD2', { effectiveType: '3g', deviceMemory: 8, hardwareConcurrency: 8 }, 2],
  ['low memory < 4 GB -> LOD2', { deviceMemory: 2, effectiveType: '4g' }, 2],
  ['few cores < 4 -> LOD2', { hardwareConcurrency: 2, effectiveType: '4g' }, 2],
  [
    'mid device, fast link -> LOD2',
    { deviceMemory: 4, hardwareConcurrency: 4, effectiveType: '4g' },
    2,
  ],
  [
    'strong device + 4g -> LOD1',
    { deviceMemory: 8, hardwareConcurrency: 8, effectiveType: '4g' },
    1,
  ],
  ['strong device, link unknown -> LOD1', { deviceMemory: 16, hardwareConcurrency: 12 }, 1],
  [
    'strong device but 3g -> LOD2',
    { deviceMemory: 16, hardwareConcurrency: 12, effectiveType: '3g' },
    2,
  ],
  [
    'memory boundary 8 GB counts as strong',
    { deviceMemory: 8, hardwareConcurrency: 8, effectiveType: '4g' },
    1,
  ],
  [
    'cores boundary 8 counts as strong',
    { deviceMemory: 8, hardwareConcurrency: 8, effectiveType: '4g' },
    1,
  ],
  [
    'strong hardware never starts at LOD0',
    { deviceMemory: 64, hardwareConcurrency: 32, effectiveType: '4g' },
    1,
  ],
];

test.describe('chooseInitialLod', () => {
  for (const [name, hints, expected] of CASES) {
    test(name, () => {
      expect(chooseInitialLod(hints)).toBe(expected);
    });
  }
});
