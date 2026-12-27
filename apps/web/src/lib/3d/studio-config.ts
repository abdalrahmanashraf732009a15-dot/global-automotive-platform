/**
 * The studio's design model (WP46, order 056).
 *
 * A design is the small set of choices the viewer can actually render: the model, the
 * body paint, the wheel design, the lighting environment, the exposure, the interior
 * tint and the camera. Nothing else lives here, because nothing else is renderable: a
 * spoiler or a body kit needs licensed part geometry the project does not own, and a
 * config that carried a chosen spoiler would claim a build that no asset can show.
 *
 * Two things this file owns, both pure and both unit-tested:
 *
 *   - the 20 features of the studio, each marked `live` or `blocked`, so the UI and the
 *     report read the same list instead of two hand-kept copies;
 *   - the link format. A shared design is a short query token, not a stored row: the
 *     studio has no account, and a link that carries the design needs no backend.
 */
import type { CameraPresetCode } from '../camera-presets';

/**
 * The finishes the studio can actually apply.
 *
 * The body list is the six paints the viewer has shipped since Stage 02: four gloss, one
 * metallic, one matte. They lived inside StudioViewer.tsx until WP46; a configurator that
 * offers them from a panel needs the same table the renderer uses, so the table lives
 * here and the viewer imports it. One source, so a swatch in the panel and the paint on
 * the car cannot drift apart.
 *
 * The interior list is new in WP46. It tints the interior material the model ships with;
 * it adds no geometry, so it is offered only on a model whose manifest declares an
 * interior mesh (the viewer reports that with a `gap:capabilities` event).
 *
 * This module deliberately has no runtime import of its own: its unit test loads it with
 * `node --experimental-strip-types`, which resolves an explicit `.ts` specifier and
 * nothing else. Everything it needs is here or is a type.
 */
export type BodyPaint = {
  key: string;
  color: string;
  metal: number;
  rough: number;
  cc: number;
  ccRough: number;
};

/** 6 paints: 4 gloss, 1 metallic, 1 matte. Applied to the body paint material only. */
export const BODY_PAINTS: readonly BodyPaint[] = [
  { key: 'red', color: '#B00020', metal: 0.1, rough: 0.35, cc: 1, ccRough: 0.08 },
  { key: 'blue', color: '#144EA6', metal: 0.1, rough: 0.35, cc: 1, ccRough: 0.08 },
  { key: 'yellow', color: '#E0A800', metal: 0.1, rough: 0.35, cc: 1, ccRough: 0.08 },
  { key: 'green', color: '#0E5A34', metal: 0.1, rough: 0.35, cc: 1, ccRough: 0.08 },
  { key: 'silver', color: '#C8C8CC', metal: 1.0, rough: 0.3, cc: 0.6, ccRough: 0.15 },
  { key: 'matte', color: '#151517', metal: 0.0, rough: 0.85, cc: 0, ccRough: 0.5 },
] as const;

export type InteriorColour = {
  key: string;
  color: string;
  /** 0 keeps the shipped texture; 1 replaces it with flat colour. */
  tint: number;
};

/**
 * Interior colours. Each one multiplies the interior material's colour, which keeps the
 * shipped texture's detail instead of flattening it to a swatch.
 */
export const INTERIOR_COLOURS: readonly InteriorColour[] = [
  { key: 'obsidian', color: '#141416', tint: 1 },
  { key: 'slate', color: '#4A4F57', tint: 1 },
  { key: 'sand', color: '#C2A97E', tint: 1 },
  { key: 'tan', color: '#8B5A2B', tint: 1 },
  { key: 'crimson', color: '#7A1F24', tint: 1 },
  { key: 'cream', color: '#E6DDCB', tint: 1 },
] as const;

export function paintAt(index: number): BodyPaint {
  return BODY_PAINTS[index] ?? BODY_PAINTS[0];
}

export function interiorColourAt(key: string | null): InteriorColour | null {
  if (!key) return null;
  return INTERIOR_COLOURS.find((c) => c.key === key) ?? null;
}

export type StudioModelId = 'coupe' | 'suv' | 'test_sport_001' | 'test_suv_001' | 'inception';
export type WheelDesign = 'original' | 'aero' | 'spoke';
export type LightingEnv = 'studio' | 'outdoor';

export const STUDIO_MODELS: readonly StudioModelId[] = [
  'coupe',
  'suv',
  'test_sport_001',
  'test_suv_001',
  'inception',
] as const;

export const EXPOSURE_MIN = 0.6;
export const EXPOSURE_MAX = 1.6;
export const EXPOSURE_DEFAULT = 1;

export const DESIGN_VERSION = 1;

export interface StudioDesign {
  version: number;
  model: StudioModelId;
  /** Index into BODY_PAINTS. */
  paint: number;
  wheels: WheelDesign;
  env: LightingEnv;
  /** Tone-mapping exposure, EXPOSURE_MIN..EXPOSURE_MAX. */
  exposure: number;
  /** Key into INTERIOR_COLOURS, or null for the interior as shipped. */
  interiorColour: string | null;
  camera: CameraPresetCode;
}

/** The car as it arrives: what "compare with the original" compares against. */
export const FACTORY_DESIGN: StudioDesign = {
  version: DESIGN_VERSION,
  model: 'coupe',
  paint: 0,
  wheels: 'original',
  env: 'studio',
  exposure: EXPOSURE_DEFAULT,
  interiorColour: null,
  camera: '360',
};

export function clampExposure(value: number): number {
  if (!Number.isFinite(value)) return EXPOSURE_DEFAULT;
  const rounded = Math.round(value * 100) / 100;
  return Math.min(EXPOSURE_MAX, Math.max(EXPOSURE_MIN, rounded));
}

export function isFactoryDesign(design: StudioDesign): boolean {
  return diffDesigns(FACTORY_DESIGN, design).length === 0;
}

/* ------------------------------------------------------------------ features */

export type FeatureState = 'live' | 'blocked';
export type FeatureGroup = 'view' | 'body' | 'interior' | 'render' | 'share';

export interface StudioFeature {
  id: string;
  /** Message key under `studioBuild.features`. */
  labelKey: string;
  group: FeatureGroup;
  state: FeatureState;
  /**
   * For a live feature: what the runtime must have for it to work (the viewer reports
   * it). For a blocked one: what the project is missing, named so the UI can say it.
   */
  requiresKey?: string;
}

/**
 * The 20 features, in the order the studio screen shows them.
 *
 * `state` is not decoration. A `live` feature is wired to the renderer in this branch;
 * a `blocked` one has no asset behind it, so its panel says what is missing instead of
 * offering a control that would change nothing.
 */
export const STUDIO_FEATURES: readonly StudioFeature[] = [
  { id: 'view3d', labelKey: 'studioBuild.featureNames.view3d', group: 'view', state: 'live' },
  { id: 'orbit360', labelKey: 'studioBuild.featureNames.orbit360', group: 'view', state: 'live' },
  { id: 'angles', labelKey: 'studioBuild.featureNames.angles', group: 'view', state: 'live' },
  {
    id: 'insideOutside',
    labelKey: 'studioBuild.featureNames.insideOutside',
    group: 'view',
    state: 'live',
    requiresKey: 'studioBuild.requires.interiorGeometry',
  },
  {
    id: 'modelSwitch',
    labelKey: 'studioBuild.featureNames.modelSwitch',
    group: 'view',
    state: 'live',
  },
  {
    id: 'bodyColours',
    labelKey: 'studioBuild.featureNames.bodyColours',
    group: 'body',
    state: 'live',
  },
  { id: 'wheels', labelKey: 'studioBuild.featureNames.wheels', group: 'body', state: 'live' },
  { id: 'lighting', labelKey: 'studioBuild.featureNames.lighting', group: 'body', state: 'live' },
  {
    id: 'interiorView',
    labelKey: 'studioBuild.featureNames.interiorView',
    group: 'interior',
    state: 'live',
    requiresKey: 'studioBuild.requires.interiorGeometry',
  },
  {
    id: 'interiorColours',
    labelKey: 'studioBuild.featureNames.interiorColours',
    group: 'interior',
    state: 'live',
    requiresKey: 'studioBuild.requires.interiorGeometry',
  },
  {
    id: 'tyres',
    labelKey: 'studioBuild.featureNames.tyres',
    group: 'body',
    state: 'blocked',
    requiresKey: 'studioBuild.requires.tyreGeometry',
  },
  {
    id: 'bumpers',
    labelKey: 'studioBuild.featureNames.bumpers',
    group: 'body',
    state: 'blocked',
    requiresKey: 'studioBuild.requires.partGeometry',
  },
  {
    id: 'grille',
    labelKey: 'studioBuild.featureNames.grille',
    group: 'body',
    state: 'blocked',
    requiresKey: 'studioBuild.requires.partGeometry',
  },
  {
    id: 'spoiler',
    labelKey: 'studioBuild.featureNames.spoiler',
    group: 'body',
    state: 'blocked',
    requiresKey: 'studioBuild.requires.partGeometry',
  },
  {
    id: 'bodyKits',
    labelKey: 'studioBuild.featureNames.bodyKits',
    group: 'body',
    state: 'blocked',
    requiresKey: 'studioBuild.requires.partGeometry',
  },
  {
    id: 'seatsTrim',
    labelKey: 'studioBuild.featureNames.seatsTrim',
    group: 'interior',
    state: 'blocked',
    requiresKey: 'studioBuild.requires.seatGeometry',
  },
  {
    id: 'realisticRender',
    labelKey: 'studioBuild.featureNames.realisticRender',
    group: 'render',
    state: 'live',
  },
  {
    id: 'saveDesign',
    labelKey: 'studioBuild.featureNames.saveDesign',
    group: 'share',
    state: 'live',
  },
  {
    id: 'shareDesign',
    labelKey: 'studioBuild.featureNames.shareDesign',
    group: 'share',
    state: 'live',
  },
  {
    id: 'compareOriginal',
    labelKey: 'studioBuild.featureNames.compareOriginal',
    group: 'share',
    state: 'live',
  },
] as const;

export function featuresByState(state: FeatureState): StudioFeature[] {
  return STUDIO_FEATURES.filter((f) => f.state === state);
}

/* ------------------------------------------------------------------ the link */

/**
 * `v1.mcoupe.p2.waero.estudio.x100.iobsidian.c360`
 *
 * Short enough to read, ordered so the same design always encodes to the same string,
 * and prefix-tagged per field so a link that loses a segment is rejected rather than
 * silently decoded into someone else's design.
 */
export function encodeDesign(design: StudioDesign): string {
  return [
    `v${DESIGN_VERSION}`,
    `m${design.model}`,
    `p${design.paint}`,
    `w${design.wheels}`,
    `e${design.env}`,
    `x${Math.round(clampExposure(design.exposure) * 100)}`,
    `i${design.interiorColour ?? 'none'}`,
    `c${design.camera}`,
  ].join('.');
}

const CAMERA_CODES: readonly CameraPresetCode[] = [
  '360',
  'exterior_front_quarter',
  'exterior_side',
  'exterior_rear',
  'interior_driver',
  'interior_dashboard',
  'interior_seats',
];

const WHEEL_DESIGNS: readonly WheelDesign[] = ['original', 'aero', 'spoke'];
const ENVS: readonly LightingEnv[] = ['studio', 'outdoor'];

function isWheel(value: string): value is WheelDesign {
  return (WHEEL_DESIGNS as readonly string[]).includes(value);
}

function isEnv(value: string): value is LightingEnv {
  return (ENVS as readonly string[]).includes(value);
}

function isModel(value: string): value is StudioModelId {
  return (STUDIO_MODELS as readonly string[]).includes(value);
}

function isCamera(value: string): value is CameraPresetCode {
  return (CAMERA_CODES as readonly string[]).includes(value);
}

/**
 * Decode a design token. Returns null when the token is not one of ours: a shared link
 * that has been edited, truncated or copied without its last segment opens the factory
 * car instead of half of someone else's.
 */
export function decodeDesign(token: string | null | undefined): StudioDesign | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 8) return null;
  if (parts[0] !== `v${DESIGN_VERSION}`) return null;

  const [, model, paint, wheels, env, exposure, interior, camera] = parts;
  if (model[0] !== 'm' || paint[0] !== 'p' || wheels[0] !== 'w' || env[0] !== 'e') return null;
  if (exposure[0] !== 'x' || interior[0] !== 'i' || camera[0] !== 'c') return null;

  const modelValue = model.slice(1);
  const paintValue = Number(paint.slice(1));
  const wheelsValue = wheels.slice(1);
  const envValue = env.slice(1);
  const exposureValue = Number(exposure.slice(1)) / 100;
  const interiorValue = interior.slice(1);
  const cameraValue = camera.slice(1);

  if (!isModel(modelValue)) return null;
  if (!Number.isInteger(paintValue) || paintValue < 0 || paintValue >= BODY_PAINTS.length) {
    return null;
  }
  if (!isWheel(wheelsValue)) return null;
  if (!isEnv(envValue)) return null;
  if (!Number.isFinite(exposureValue)) return null;
  if (!isCamera(cameraValue)) return null;

  let interiorColour: string | null = null;
  if (interiorValue !== 'none') {
    if (!INTERIOR_COLOURS.some((c) => c.key === interiorValue)) return null;
    interiorColour = interiorValue;
  }

  return {
    version: DESIGN_VERSION,
    model: modelValue,
    paint: paintValue,
    wheels: wheelsValue,
    env: envValue,
    exposure: clampExposure(exposureValue),
    interiorColour,
    camera: cameraValue,
  };
}

export type DesignField = keyof Omit<StudioDesign, 'version'>;

export interface DesignChange {
  field: DesignField;
  /** Message key naming the field, for the compare panel. */
  labelKey: string;
  from: string;
  to: string;
}

const FIELD_LABELS: Record<DesignField, string> = {
  model: 'studioBuild.fields.model',
  paint: 'studioBuild.fields.paint',
  wheels: 'studioBuild.fields.wheels',
  env: 'studioBuild.fields.env',
  exposure: 'studioBuild.fields.exposure',
  interiorColour: 'studioBuild.fields.interiorColour',
  camera: 'studioBuild.fields.camera',
};

/** Human-readable value of one field, as the compare panel prints it. */
export function fieldValue(design: StudioDesign, field: DesignField): string {
  switch (field) {
    case 'model':
      return design.model;
    case 'paint':
      return BODY_PAINTS[design.paint]?.key ?? String(design.paint);
    case 'wheels':
      return design.wheels;
    case 'env':
      return design.env;
    case 'exposure':
      return design.exposure.toFixed(2);
    case 'interiorColour':
      return design.interiorColour ?? 'as-shipped';
    case 'camera':
      return design.camera;
  }
}

/**
 * What changed between the original and the modified car, field by field. The compare
 * panel prints exactly this list, so it can never claim a modification the renderer
 * did not apply: every field here is one the viewer reads.
 */
export function diffDesigns(original: StudioDesign, modified: StudioDesign): DesignChange[] {
  const fields: DesignField[] = [
    'model',
    'paint',
    'wheels',
    'env',
    'exposure',
    'interiorColour',
    'camera',
  ];
  const changes: DesignChange[] = [];
  for (const field of fields) {
    const from = fieldValue(original, field);
    const to = fieldValue(modified, field);
    if (from !== to) changes.push({ field, labelKey: FIELD_LABELS[field], from, to });
  }
  return changes;
}

/** The query string a share link carries, without the leading '?'. */
export function designQuery(design: StudioDesign): string {
  return `d=${encodeDesign(design)}`;
}
