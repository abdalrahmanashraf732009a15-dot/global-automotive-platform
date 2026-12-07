/**
 * Camera presets for the studio (Phase A).
 *
 * The database table camera_presets (migration 0004) is the source of truth for
 * a model's stored camera positions. These defaults are the fallback the viewer
 * uses when a model has no rows yet, and they are the named set the UI offers:
 * 360, front, rear, side, 45 and interior.
 */
import type { AssetBounds, Vec3 } from './asset-manifest';

export type CameraPresetCode =
  | '360'
  | 'exterior_front_quarter'
  | 'exterior_side'
  | 'exterior_rear'
  | 'interior_driver'
  | 'interior_dashboard'
  | 'interior_seats';

export interface CameraPreset {
  code: CameraPresetCode;
  kind: 'exterior' | 'interior';
  /** Azimuth in degrees around the model. 0 looks at the front (+Z), 90 at the +X side. */
  azimuthDeg: number;
  /** Elevation in degrees above the model's horizontal plane. */
  elevationDeg: number;
  /** Orbit distance as a multiple of the model's largest bounding-box side. */
  distanceFactor: number;
  fovDeg: number;
  sortOrder: number;
  /** Absolute camera position when a database row supplies one. */
  position?: Vec3;
  /** Absolute look-at target when a database row supplies one. */
  target?: Vec3;
  /** Interior eye offset from the interior anchor, as a fraction of the model size. */
  eyeOffsetFraction?: Vec3;
  /** Which way an interior preset looks. Defaults to forward (+Z). */
  look?: 'forward' | 'rearward';
}

export const CAMERA_PRESET_CODES: readonly CameraPresetCode[] = [
  '360',
  'exterior_front_quarter',
  'exterior_side',
  'exterior_rear',
  'interior_driver',
  'interior_dashboard',
  'interior_seats',
];

export const DEFAULT_CAMERA_PRESETS: readonly CameraPreset[] = [
  {
    code: '360',
    kind: 'exterior',
    azimuthDeg: 35,
    elevationDeg: 12,
    distanceFactor: 1.9,
    fovDeg: 40,
    sortOrder: 0,
  },
  {
    code: 'exterior_front_quarter',
    kind: 'exterior',
    azimuthDeg: 45,
    elevationDeg: 18,
    distanceFactor: 1.8,
    fovDeg: 40,
    sortOrder: 1,
  },
  {
    code: 'exterior_side',
    kind: 'exterior',
    azimuthDeg: 90,
    elevationDeg: 6,
    distanceFactor: 1.8,
    fovDeg: 40,
    sortOrder: 2,
  },
  {
    code: 'exterior_rear',
    kind: 'exterior',
    azimuthDeg: 180,
    elevationDeg: 8,
    distanceFactor: 1.7,
    fovDeg: 40,
    sortOrder: 3,
  },
  {
    code: 'interior_driver',
    kind: 'interior',
    azimuthDeg: 0,
    elevationDeg: 0,
    distanceFactor: 0.2,
    fovDeg: 70,
    sortOrder: 4,
    look: 'forward',
  },
  {
    code: 'interior_dashboard',
    kind: 'interior',
    azimuthDeg: 0,
    elevationDeg: 0,
    distanceFactor: 0.2,
    fovDeg: 78,
    sortOrder: 5,
    eyeOffsetFraction: [0, -0.02, 0.08],
    look: 'forward',
  },
  {
    code: 'interior_seats',
    kind: 'interior',
    azimuthDeg: 0,
    elevationDeg: 0,
    distanceFactor: 0.2,
    fovDeg: 72,
    sortOrder: 6,
    eyeOffsetFraction: [0, 0.02, -0.22],
    look: 'rearward',
  },
];

export function isPresetCode(value: string): value is CameraPresetCode {
  return (CAMERA_PRESET_CODES as readonly string[]).includes(value);
}

/** Cycles to the next preset, so a single button can walk the whole set. */
export function nextPreset(
  code: CameraPresetCode,
  presets: readonly CameraPreset[] = DEFAULT_CAMERA_PRESETS,
): CameraPresetCode {
  const ordered = [...presets].sort((a, b) => a.sortOrder - b.sortOrder);
  const i = ordered.findIndex((p) => p.code === code);
  return ordered[(i + 1) % ordered.length].code;
}

/**
 * A row from camera_presets, mapped to the viewer's shape. The stored position
 * and target win over the computed angles, so editing a row in Postgres changes
 * the camera without a deploy.
 */
export function presetFromDbRow(row: {
  code: string;
  kind: string;
  position: unknown;
  target: unknown;
  fov: number | string;
  sort_order?: number;
}): CameraPreset {
  const fallback = DEFAULT_CAMERA_PRESETS.find((p) => p.code === row.code);
  const code = isPresetCode(row.code) ? row.code : (fallback?.code ?? '360');
  const position =
    Array.isArray(row.position) && row.position.length === 3 ? (row.position as Vec3) : undefined;
  const target =
    Array.isArray(row.target) && row.target.length === 3 ? (row.target as Vec3) : undefined;
  return {
    code,
    kind: row.kind === 'interior' ? 'interior' : 'exterior',
    azimuthDeg: fallback?.azimuthDeg ?? 35,
    elevationDeg: fallback?.elevationDeg ?? 12,
    distanceFactor: fallback?.distanceFactor ?? 1.9,
    fovDeg: Number(row.fov) || fallback?.fovDeg || 40,
    sortOrder: row.sort_order ?? fallback?.sortOrder ?? 0,
    position,
    target,
    eyeOffsetFraction: fallback?.eyeOffsetFraction,
    look: fallback?.look,
  };
}

export interface ResolvedCamera {
  position: Vec3;
  target: Vec3;
  fov: number;
}

const centreOf = (b: AssetBounds): Vec3 => [
  (b.min[0] + b.max[0]) / 2,
  (b.min[1] + b.max[1]) / 2,
  (b.min[2] + b.max[2]) / 2,
];

const largestSide = (b: AssetBounds): number => Math.max(b.size[0], b.size[1], b.size[2], 0.001);

/**
 * Turns a preset plus the model's bounding box into a camera position, a
 * look-at target and a field of view. Pure, so it is cheap to call on every
 * preset change and on every resize.
 */
export function resolveCamera(
  preset: CameraPreset,
  bounds: AssetBounds,
  interiorAnchor?: Vec3,
): ResolvedCamera {
  if (preset.position && preset.target) {
    return { position: preset.position, target: preset.target, fov: preset.fovDeg };
  }
  const centre = centreOf(bounds);
  const side = largestSide(bounds);

  if (preset.kind === 'interior') {
    const base: Vec3 = interiorAnchor ?? [centre[0], centre[1], centre[2]];
    const off = preset.eyeOffsetFraction ?? [0, 0, 0];
    const eye: Vec3 = [
      base[0] + off[0] * bounds.size[0],
      base[1] + off[1] * bounds.size[1],
      base[2] + off[2] * bounds.size[2],
    ];
    // Interior presets look forward (+Z) or rearward, with a slight downward tilt.
    const dir = preset.look === 'rearward' ? -1 : 1;
    const target: Vec3 = [eye[0], eye[1] - bounds.size[1] * 0.05, eye[2] + dir * side * 0.5];
    return { position: eye, target, fov: preset.fovDeg };
  }

  const az = (preset.azimuthDeg * Math.PI) / 180;
  const el = (preset.elevationDeg * Math.PI) / 180;
  const distance = side * preset.distanceFactor;
  const position: Vec3 = [
    centre[0] + distance * Math.cos(el) * Math.sin(az),
    centre[1] + distance * Math.sin(el),
    centre[2] + distance * Math.cos(el) * Math.cos(az),
  ];
  return { position, target: centre, fov: preset.fovDeg };
}
