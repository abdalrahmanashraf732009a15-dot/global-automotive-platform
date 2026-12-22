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
    /* A longer lens than the first pass. At 40 degrees the camera had to stand about
       three car-lengths-and-a-half away to fill a wide stage, and at that distance the
       near corner of the car projected far larger than the far one: the bumper ran off
       the frame. The same framing from further back with a narrower lens keeps the car
       in the frame without stretching it. */
    azimuthDeg: 35,
    elevationDeg: 12,
    distanceFactor: 1.9,
    fovDeg: 26,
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
 * The distance at which a sphere of `radius` fills `fill` of the smaller field of
 * view at this aspect ratio.
 *
 * A fixed multiple of the model's largest side gave a different amount of empty
 * space for every model and every stage shape: the car sat small in a wide stage
 * and was cut off in a narrow one. Deriving the distance from the bounds and the
 * stage's own aspect keeps the padding a constant share of the frame.
 */
export function fitDistance(radius: number, fovDeg: number, aspect: number, fill = 0.9): number {
  const vFov = (fovDeg * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(aspect, 0.2));
  const fov = Math.min(vFov, hFov);
  return (radius / Math.sin(fov / 2)) * fill;
}

/**
 * The distance at which a box fills the frame, measured on what the camera
 * actually sees.
 *
 * Fitting the half-diagonal (the old sphere fit) undersizes a car: the diagonal
 * is dominated by length, and length is the side that projects into the frame
 * least when the camera looks at the car from three quarters. This projects the
 * box onto the camera's own right and up vectors, so the horizontal and vertical
 * extents are the ones on screen, and takes the distance that fits both.
 *
 * `margin` is the padding: 1 is the car exactly touching the frame, 1.08 leaves
 * four percent on each side.
 */
export function fitBoxDistance(
  size: Vec3,
  fovDeg: number,
  aspect: number,
  azimuthDeg = 0,
  elevationDeg = 0,
  margin = 1.14,
): number {
  const vFov = (fovDeg * Math.PI) / 180;
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(aspect, 0.2));
  const az = (azimuthDeg * Math.PI) / 180;
  const el = (elevationDeg * Math.PI) / 180;
  const hx = size[0] / 2;
  const hy = size[1] / 2;
  const hz = size[2] / 2;
  const sa = Math.abs(Math.sin(az));
  const ca = Math.abs(Math.cos(az));
  const se = Math.abs(Math.sin(el));
  const ce = Math.abs(Math.cos(el));
  /* Half the box as seen along the camera's right, up and forward vectors. */
  const halfW = hx * ca + hz * sa;
  const halfH = hx * se * sa + hy * ce + hz * se * ca;
  /* The near corner of a long box sits closer to the camera than its centre and so
     projects larger than an orthographic fit predicts. The margin carries that: at
     these distances a car needs a few percent of pull-back to clear the frame edge,
     and adding the box's half depth instead would double the padding. */
  const dH = halfW / Math.tan(hFov / 2);
  const dV = halfH / Math.tan(vFov / 2);
  return Math.max(dH, dV) * margin;
}

/**
 * Keeps a camera's direction and target but moves it to the fitted distance.
 *
 * A stored camera row fixes the angle a curator chose; it does not know how big
 * the stage is today. Refitting the distance keeps that angle and fills the
 * stage, instead of leaving the car small in a wide panel or cut off in a narrow
 * one.
 */
/* The preview coupe is a placeholder with no fine detail, and the review asked for a
   wider framing on it alone: 2.4x the fit against the 1.9 the presets were built around.
   Every other model passes no margin, so the shared presets and the catalogue's 72
   vehicles keep the framing they have today. */
export const PREVIEW_WIDE_MARGIN: Record<string, number> = { preview_coupe: 2.4 / 1.9 };

export function modelCameraMargin(model: string): number {
  return PREVIEW_WIDE_MARGIN[model] ?? 1;
}

export function refitCamera(
  cam: ResolvedCamera,
  bounds: AssetBounds,
  aspect: number,
  margin = 1,
): ResolvedCamera {
  const dx = cam.position[0] - cam.target[0];
  const dy = cam.position[1] - cam.target[1];
  const dz = cam.position[2] - cam.target[2];
  const len = Math.hypot(dx, dy, dz) || 1;
  const centre = centreOf(bounds);
  /* An interior camera sits inside the model's box. Refitting it to the outside of
     the box would throw the visitor out of the cabin, so it keeps its position. */
  const inside =
    Math.abs(cam.position[0] - centre[0]) < bounds.size[0] / 2 &&
    Math.abs(cam.position[1] - centre[1]) < bounds.size[1] / 2 &&
    Math.abs(cam.position[2] - centre[2]) < bounds.size[2] / 2;
  if (inside) return cam;
  const az = (Math.atan2(dx, dz) * 180) / Math.PI;
  const el = (Math.asin(Math.max(-1, Math.min(1, dy / len))) * 180) / Math.PI;
  const distance = fitBoxDistance(bounds.size, cam.fov, aspect, az, el) * margin;
  return {
    position: [
      cam.target[0] + (dx / len) * distance,
      cam.target[1] + (dy / len) * distance,
      cam.target[2] + (dz / len) * distance,
    ],
    target: cam.target,
    fov: cam.fov,
  };
}

/**
 * Turns a preset plus the model's bounding box into a camera position, a
 * look-at target and a field of view. Pure, so it is cheap to call on every
 * preset change and on every resize.
 */
export function resolveCamera(
  preset: CameraPreset,
  bounds: AssetBounds,
  interiorAnchor?: Vec3,
  aspect = 16 / 9,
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
  /* The model is a box, not a sphere: a car's half-diagonal is dominated by a
     length it does not have, so the box is fitted per axis and the fitted
     distance is what keeps the padding constant relative to the stage.
     distanceFactor stays as a per-preset tightening knob around that fit. */
  const distance =
    fitBoxDistance(bounds.size, preset.fovDeg, aspect, preset.azimuthDeg, preset.elevationDeg) *
    (preset.distanceFactor / 1.9);
  const position: Vec3 = [
    centre[0] + distance * Math.cos(el) * Math.sin(az),
    centre[1] + distance * Math.sin(el),
    centre[2] + distance * Math.cos(el) * Math.cos(az),
  ];
  return { position, target: centre, fov: preset.fovDeg };
}
