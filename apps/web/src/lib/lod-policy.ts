/**
 * Adaptive LOD policy (Stage 03, J6). Pure function, unit-tested over a table.
 *
 * THRESHOLDS ARE PROPOSED, NOT MEASURED. They encode the starting rule from
 * docs/3d-spike.md ("ship LOD2 first, upgrade later"): begin at the smallest
 * model and only start higher when the device and connection both look strong.
 * Real-device runs (docs/REAL_DEVICE_SHEET.md) will tune these numbers.
 *
 * LOD numbering: 0 = highest detail, 2 = lowest detail.
 */

export interface DeviceHints {
  /** navigator.deviceMemory (GB). Undefined when the browser does not report it. */
  deviceMemory?: number;
  /** navigator.hardwareConcurrency. Undefined when unavailable. */
  hardwareConcurrency?: number;
  /** NetworkInformation.effectiveType. */
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  /** NetworkInformation.saveData. */
  saveData?: boolean;
}

export type LodLevel = 0 | 1 | 2;

export function chooseInitialLod(h: DeviceHints): LodLevel {
  // Data-saver or a slow link always wins: smallest asset first.
  if (h.saveData === true) return 2;
  if (h.effectiveType === 'slow-2g' || h.effectiveType === '2g') return 2;
  if (h.effectiveType === '3g') return 2;

  const mem = h.deviceMemory;
  const cores = h.hardwareConcurrency;

  // Explicitly weak hardware: start at LOD2.
  if (mem !== undefined && mem < 4) return 2;
  if (cores !== undefined && cores < 4) return 2;

  // Strong on both axes and a fast link: LOD1 (still not LOD0 - the spike rule
  // is to earn the upgrade, and the runtime auto-quality ladder can step up
  // after load). PROPOSED thresholds: >= 8 GB and >= 8 cores, 4g.
  if (
    mem !== undefined &&
    mem >= 8 &&
    cores !== undefined &&
    cores >= 8 &&
    (h.effectiveType === undefined || h.effectiveType === '4g')
  ) {
    return 1;
  }

  // Everything else, including "browser tells us nothing": safe default LOD2.
  return 2;
}
