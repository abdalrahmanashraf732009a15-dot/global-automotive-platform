/**
 * The studio's design model (WP7).
 *
 * One plain object says everything the visitor has built, and everything in the studio
 * reads it: the viewer, the controls, and the copy saved in the browser. It is small
 * enough to validate, which matters because a stored config is untrusted input: it may
 * be months old, hand-edited, or written by an older build. validateConfig is the single
 * gate it passes, and it always returns a config the renderer can use.
 *
 * IMPLEMENTED_FEATURES is the honest count for this phase: seven of the twenty the plan
 * lists. The other thirteen are M8 and are not named here, because the plan's own list
 * lives in the order document, not in this repository, and inventing names for them here
 * would make a promise nobody can check.
 */

export const PAINT_FINISHES = ['gloss', 'metallic', 'matte', 'satin'] as const;
export type PaintFinish = (typeof PAINT_FINISHES)[number];

/**
 * The paint colours the studio offers. The stored value is the hex, so a future free
 * colour picker writes the same field; the ids are only for the labels.
 */
export const PAINT_COLORS = [
  { id: 'electric', hex: '#144EA6' },
  { id: 'midnight', hex: '#0F2A4A' },
  { id: 'crimson', hex: '#B00020' },
  { id: 'graphite', hex: '#2B2E33' },
  { id: 'silver', hex: '#C8C8CC' },
  { id: 'sand', hex: '#C9B48A' },
  { id: 'racing-green', hex: '#0E5A34' },
  { id: 'pearl', hex: '#EDEDE6' },
] as const;
export type PaintColorId = (typeof PAINT_COLORS)[number]['id'];

export const WHEEL_DESIGNS = ['original', 'aero', 'spoke'] as const;
export type WheelDesign = (typeof WHEEL_DESIGNS)[number];

export const SPOILER_OPTIONS = ['none', 'lip', 'wing'] as const;
export type SpoilerOption = (typeof SPOILER_OPTIONS)[number];

export const BODY_KIT_OPTIONS = ['none', 'street'] as const;
export type BodyKitOption = (typeof BODY_KIT_OPTIONS)[number];

export const INTERIOR_TRIMS = ['black', 'tan', 'red', 'grey'] as const;
export type InteriorTrim = (typeof INTERIOR_TRIMS)[number];

export const VIEWS = ['exterior', 'interior'] as const;
export type StudioView = (typeof VIEWS)[number];

export interface DesignConfig {
  modelId: string;
  view: StudioView;
  paint: { color: string; finish: PaintFinish };
  wheels: WheelDesign;
  interior: InteriorTrim;
  spoiler: SpoilerOption;
  bodyKit: BodyKitOption;
}

/** What the studio can offer on the model a config names. */
export type StudioFeature =
  'exterior' | 'interior' | 'wheels' | 'paint' | 'spoiler' | 'bodyKit' | 'save';

export const IMPLEMENTED_FEATURES: readonly StudioFeature[] = [
  'exterior',
  'wheels',
  'paint',
  'spoiler',
  'bodyKit',
  'save',
];

/**
 * Fourteen of the plan's twenty, declared as a count only: see the file comment.
 *
 * The interior view is one of them, not one of the six above. Its camera, its trim
 * control and its material rule all work, but none of the four models has a cockpit:
 * the coupe's interior is a bare shell and the test vehicles carry one box. A view of
 * the inside of an empty body is not a working feature, so it is disabled on every
 * model with that reason and it is not counted.
 */
export const PLANNED_FEATURE_COUNT = 14;

export interface ModelCapabilities {
  interior: boolean;
  wheels: boolean;
  spoiler: boolean;
  bodyKit: boolean;
}

/** One vehicle model, as apps/web/src/data/3d/models.json describes it. */
export interface Model3D {
  id: string;
  /** Key in the `studio` messages namespace; the model names stay translated. */
  labelKey: string;
  files: { '0': string; '1': string; '2': string };
  license: string;
  /** Empty only for assets generated in this repository; see the note in models.json. */
  licenseUrl: string;
  attribution: string;
  author: string;
  sourceUrl: string;
  approvalStatus: string;
  /** True for every asset that is not approved for production: internal test only. */
  internalOnly?: boolean;
  capabilities: ModelCapabilities;
}

export interface WheelAsset {
  id: string;
  file: string;
  license: string;
  licenseUrl: string;
  attribution: string;
  sourceUrl: string;
}

export const DEFAULT_CONFIG: DesignConfig = {
  /* The coupe is the model the studio has always opened on (it is the poster the page
     shipped with), and it is the one a visitor recognises as a car rather than as the
     procedural test body. */
  modelId: 'coupe',
  view: 'exterior',
  paint: { color: '#144EA6', finish: 'gloss' },
  wheels: 'original',
  interior: 'black',
  spoiler: 'none',
  bodyKit: 'none',
};

export function defaultConfigFor(modelId: string): DesignConfig {
  return {
    ...DEFAULT_CONFIG,
    modelId,
    paint: { ...DEFAULT_CONFIG.paint },
  };
}

export interface ValidationResult {
  ok: boolean;
  /** Always usable: an invalid field falls back to the default, and `errors` says which. */
  config: DesignConfig;
  errors: string[];
}

const HEX_COLOUR = /^#[0-9a-fA-F]{6}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function oneOf<T extends string>(allowed: readonly T[], value: unknown, fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

/**
 * Turns anything into a config the viewer can render, and says what it had to replace.
 *
 * The model has to be one of the models actually shipped: a stored config that names a
 * model this build no longer carries would otherwise ask the loader for a path that does
 * not exist. An empty model list is not an error here (it is the state the studio shows
 * when no licensed model is available); validateConfig keeps the default id and reports
 * nothing, and the page decides what to show.
 */
export function validateConfig(value: unknown, models: readonly Model3D[]): ValidationResult {
  const errors: string[] = [];
  const firstModel = models[0]?.id ?? DEFAULT_CONFIG.modelId;
  const config = defaultConfigFor(firstModel);

  if (!isRecord(value)) {
    return { ok: false, config, errors: ['config is not an object'] };
  }

  if (typeof value.modelId === 'string' && models.some((m) => m.id === value.modelId)) {
    config.modelId = value.modelId;
  } else if (value.modelId !== undefined) {
    errors.push(`unknown modelId: ${String(value.modelId)}`);
  }

  const view = oneOf(VIEWS, value.view, config.view);
  if (value.view !== undefined && view !== value.view)
    errors.push(`unknown view: ${String(value.view)}`);
  config.view = view;

  const paint = isRecord(value.paint) ? value.paint : {};
  if (typeof paint.color === 'string' && HEX_COLOUR.test(paint.color)) {
    config.paint.color = paint.color;
  } else if (paint.color !== undefined) {
    errors.push(`paint.color is not a #rrggbb colour: ${String(paint.color)}`);
  }
  const finish = oneOf(PAINT_FINISHES, paint.finish, config.paint.finish);
  if (paint.finish !== undefined && finish !== paint.finish) {
    errors.push(`unknown paint.finish: ${String(paint.finish)}`);
  }
  config.paint.finish = finish;

  config.wheels = oneOf(WHEEL_DESIGNS, value.wheels, config.wheels);
  if (value.wheels !== undefined && config.wheels !== value.wheels) {
    errors.push(`unknown wheels: ${String(value.wheels)}`);
  }

  config.interior = oneOf(INTERIOR_TRIMS, value.interior, config.interior);
  if (value.interior !== undefined && config.interior !== value.interior) {
    errors.push(`unknown interior trim: ${String(value.interior)}`);
  }

  config.spoiler = oneOf(SPOILER_OPTIONS, value.spoiler, config.spoiler);
  if (value.spoiler !== undefined && config.spoiler !== value.spoiler) {
    errors.push(`unknown spoiler: ${String(value.spoiler)}`);
  }

  config.bodyKit = oneOf(BODY_KIT_OPTIONS, value.bodyKit, config.bodyKit);
  if (value.bodyKit !== undefined && config.bodyKit !== value.bodyKit) {
    errors.push(`unknown body kit: ${String(value.bodyKit)}`);
  }

  return { ok: errors.length === 0, config, errors };
}

/** The model a config names, or undefined when the build no longer ships it. */
export function modelFor(models: readonly Model3D[], modelId: string): Model3D | undefined {
  return models.find((m) => m.id === modelId);
}

/**
 * Whether a control can do anything on this model. A disabled control that says why is
 * honest; one that silently does nothing is the thing the owner called out.
 */
export function isAvailable(feature: StudioFeature, model: Model3D | undefined): boolean {
  if (feature === 'save' || feature === 'paint' || feature === 'exterior') return true;
  if (!model) return false;
  if (feature === 'interior') return model.capabilities.interior;
  if (feature === 'wheels') return model.capabilities.wheels;
  if (feature === 'spoiler') return model.capabilities.spoiler;
  return model.capabilities.bodyKit;
}
