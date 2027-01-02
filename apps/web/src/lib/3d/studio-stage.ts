import { STUDIO_CATEGORIES, type StudioOption } from './studio-approved-catalog';
import type { StudioDesignState } from './studio-design-state';

/**
 * Design → real GLB stage parameters (studio design-match, 2027-01-01).
 *
 * The approved studio design is drawn on the real three.js model, not on a
 * stand-in illustration: every parameter here is something the shipped GLB
 * actually has — a body-paint material, a glass material, emissive lamp
 * materials, tyre/rim materials, an interior material, replaceable wheel
 * geometry, and the scene's own light/environment. A category the model has
 * no separate geometry or material for (spoiler, mirrors, roof, seats, and
 * the trim pieces on models that merge them into the body) is reported by
 * `unavailableCategories` so the panel can say so honestly instead of
 * offering buttons that change nothing.
 */

export type StudioModelKey = 'coupe' | 'suv' | 'mazda-3-hatchback';

export interface PaintFinish {
  id: string;
  metal: number;
  rough: number;
  clearcoat: number;
  clearcoatRough: number;
}

/** Exterior finishes offered beside the colour grid (design: colour + finish). */
export const PAINT_FINISHES: readonly PaintFinish[] = [
  { id: 'gloss', metal: 0.15, rough: 0.32, clearcoat: 1, clearcoatRough: 0.08 },
  { id: 'metallic', metal: 0.85, rough: 0.3, clearcoat: 0.7, clearcoatRough: 0.12 },
  { id: 'pearl', metal: 0.45, rough: 0.22, clearcoat: 1, clearcoatRough: 0.04 },
  { id: 'satin', metal: 0.25, rough: 0.55, clearcoat: 0.25, clearcoatRough: 0.35 },
  { id: 'matte', metal: 0.0, rough: 0.85, clearcoat: 0, clearcoatRough: 0.5 },
] as const;

export function finishById(id: string | undefined): PaintFinish {
  return PAINT_FINISHES.find((f) => f.id === id) ?? PAINT_FINISHES[0];
}

export interface EnvPreset {
  /** CSS backdrop gradient (top, horizon) drawn behind the transparent canvas. */
  sky: [string, string];
  /** Horizon glow colour for the generated skyline backdrop. */
  glow: string;
  /** three.js environment (reflection) intensity. */
  envIntensity: number;
  /** Key-light intensity multiplier. */
  sun: number;
  /** True for the night-city family: skyline silhouettes + lit windows. */
  city: boolean;
}

/** One preset per environment option, in catalogue order (env-1 … env-12). */
export const ENV_PRESETS: readonly EnvPreset[] = [
  { sky: ['#e8eef6', '#f7faff'], glow: '#ffffff', envIntensity: 1.0, sun: 1.0, city: false }, // white studio
  { sky: ['#9db8d6', '#dbe7f5'], glow: '#ffe9c4', envIntensity: 0.9, sun: 1.0, city: true }, // city street
  { sky: ['#e8c890', '#f2dfba'], glow: '#ffd9a0', envIntensity: 0.85, sun: 1.15, city: false }, // desert
  { sky: ['#7fb8d8', '#cfe8f2'], glow: '#ffffff', envIntensity: 0.95, sun: 1.05, city: false }, // coast
  { sky: ['#a8c0b8', '#d8e4d8'], glow: '#ffffff', envIntensity: 0.85, sun: 0.95, city: false }, // mountains
  { sky: ['#5a6b84', '#aebdd2'], glow: '#dfe9f7', envIntensity: 0.9, sun: 1.0, city: false }, // race track
  { sky: ['#14161c', '#262b36'], glow: '#7fc0ff', envIntensity: 0.75, sun: 0.85, city: false }, // luxury garage
  { sky: ['#050914', '#16294a'], glow: '#3d6bd8', envIntensity: 0.65, sun: 0.7, city: true }, // city night (design default)
  { sky: ['#3a2a4a', '#e08a5a'], glow: '#ffb08a', envIntensity: 0.8, sun: 0.9, city: true }, // sunset
  { sky: ['#c8d8ea', '#eef4fa'], glow: '#ffffff', envIntensity: 1.05, sun: 1.0, city: false }, // snow
  { sky: ['#2e4a38', '#7fa88a'], glow: '#d8ecd8', envIntensity: 0.8, sun: 0.9, city: false }, // forest
  { sky: ['#8aa4c4', '#dce6f2'], glow: '#ffffff', envIntensity: 0.95, sun: 1.05, city: false }, // airfield
] as const;

/** The design opens on the night-city backdrop, not the white studio. */
export const DEFAULT_ENVIRONMENT_ID = 'env-8';

export interface LightingPreset {
  exposure: number;
  sunIntensity: number;
  sunColor: string;
}

/** One preset per lighting option, in catalogue order (lighting-1 … 10). */
export const LIGHTING_PRESETS: readonly LightingPreset[] = [
  { exposure: 1.1, sunIntensity: 2.6, sunColor: '#ffffff' },
  { exposure: 1.0, sunIntensity: 2.0, sunColor: '#ffb08a' },
  { exposure: 0.85, sunIntensity: 1.2, sunColor: '#9db8ff' },
  { exposure: 1.05, sunIntensity: 1.7, sunColor: '#f2f5fa' },
  { exposure: 1.15, sunIntensity: 3.0, sunColor: '#ffffff' },
  { exposure: 1.2, sunIntensity: 2.8, sunColor: '#fff4e0' },
  { exposure: 0.95, sunIntensity: 1.8, sunColor: '#ff9a6a' },
  { exposure: 0.75, sunIntensity: 1.0, sunColor: '#7fa9ff' },
  { exposure: 1.0, sunIntensity: 1.5, sunColor: '#eaf1fd' },
  { exposure: 1.25, sunIntensity: 3.4, sunColor: '#ffe9c4' },
] as const;

export type WheelDesign = 'original' | 'aero' | 'spoke';

export interface StageParams {
  paintColor: string;
  finish: PaintFinish;
  wheelDesign: WheelDesign;
  rimColor: string;
  rimRough: number;
  tyreColor: string;
  tyreRough: number;
  glassOpacity: number;
  lightsColor: string;
  lightsIntensity: number;
  interiorColor: string;
  grilleColor: string;
  grilleRough: number;
  splitterColor: string;
  splitterRough: number;
  bumperColor: string;
  bumperRough: number;
  exhaustColor: string;
  exhaustRough: number;
  env: EnvPreset;
  lighting: LightingPreset;
}

function optionOf(catId: string, design: StudioDesignState): StudioOption {
  const cat = STUDIO_CATEGORIES.find((c) => c.id === catId);
  if (!cat) throw new Error(`unknown studio category ${catId}`);
  return cat.options.find((o) => o.id === design.selections[catId]) ?? cat.options[0];
}

function variantOf(opt: StudioOption): number {
  return opt.variant ?? 0;
}

/** Glass opacity a tint option actually renders (0.25 clear .. 0.97). */
export function glassOpacityForTint(opt: StudioOption): number {
  return 0.25 + (opt.value ?? 0) * 0.8;
}

/** The dark sidewall shade a tyre option actually renders. */
export function tyreColourForOption(opt: StudioOption): string {
  return shade(opt.color ?? '#ffffff', 0.06 + variantOf(opt) * 0.016);
}

/**
 * CSS background for an option's swatch: the colour the stage will
 * really draw, not the catalogue's raw parameter. Tyre options store
 * a bright tint seed that renders as a near-black sidewall shade,
 * lighting options render their preset's sun colour, tint options
 * render dark glass at their opacity, and environment options render
 * their backdrop gradient — a swatch promising bright red tyres or a
 * white lamp the stage never draws is a dead promise in miniature.
 */
export function optionSwatchBackground(catId: string, opt: StudioOption): string | undefined {
  if (catId === 'tyres') return tyreColourForOption(opt);
  if (catId === 'lighting') {
    return LIGHTING_PRESETS[variantOf(opt) % LIGHTING_PRESETS.length].sunColor;
  }
  if (catId === 'tint') return `rgba(16, 22, 31, ${glassOpacityForTint(opt).toFixed(2)})`;
  if (catId === 'environment') {
    const env = ENV_PRESETS[variantOf(opt) % ENV_PRESETS.length];
    return `linear-gradient(180deg, ${env.sky[0]}, ${env.sky[1]})`;
  }
  return opt.color;
}

/** Darken a hex colour toward black by `keep` (0..1 of the original). */
export function shade(hex: string, keep: number): string {
  const n = Number.parseInt(hex.replace('#', ''), 16);
  const r = Math.round(((n >> 16) & 255) * keep);
  const g = Math.round(((n >> 8) & 255) * keep);
  const b = Math.round((n & 255) * keep);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function stageFromDesign(design: StudioDesignState): StageParams {
  const paint = optionOf('paint', design);
  const wheels = optionOf('wheels', design);
  const tyres = optionOf('tyres', design);
  const tint = optionOf('tint', design);
  const lights = optionOf('lights', design);
  const interior = optionOf('interior', design);
  const envOpt = optionOf('environment', design);
  const lightingOpt = optionOf('lighting', design);
  const wheelVariant = variantOf(wheels);
  return {
    paintColor: design.customColors.paint ?? paint.color ?? '#266ae9',
    finish: finishById(design.finish),
    /* 24 wheel options = 3 real designs × 4 rim colours × 2 rim finishes,
       in that cycle, matching the option names. */
    wheelDesign: (['original', 'aero', 'spoke'] as const)[wheelVariant % 3],
    rimColor: wheels.color ?? '#c8ccd2',
    rimRough: wheelVariant >= 12 ? 0.65 : 0.28,
    /* Tyre options are sidewall shades/finishes: the catalogue colour is
       kept as a dark tint so a tyre never turns bright red. */
    tyreColor: tyreColourForOption(tyres),
    tyreRough: 0.45 + (variantOf(tyres) % 5) * 0.11,
    /* tint value 0..0.9 → glass opacity 0.25 (clear) .. 0.97 (limo). */
    glassOpacity: glassOpacityForTint(tint),
    lightsColor: lights.color ?? '#ffe9a8',
    lightsIntensity: 0.5 + variantOf(lights) * 0.22,
    interiorColor: design.customColors.interior ?? interior.color ?? '#1c2a3b',
    /* Trim options cycle a few colours; roughness steps with the variant
       so no two options render identically. */
    grilleColor: optionOf('grille', design).color ?? '#15171a',
    grilleRough: 0.15 + variantOf(optionOf('grille', design)) * 0.045,
    splitterColor: optionOf('splitters', design).color ?? '#15171a',
    splitterRough: 0.3 + variantOf(optionOf('splitters', design)) * 0.04,
    bumperColor: optionOf('bumpers', design).color ?? '#15171a',
    bumperRough: 0.25 + variantOf(optionOf('bumpers', design)) * 0.04,
    exhaustColor: optionOf('exhaust', design).color ?? '#c8ccd2',
    exhaustRough: 0.12 + variantOf(optionOf('exhaust', design)) * 0.045,
    env: ENV_PRESETS[variantOf(envOpt) % ENV_PRESETS.length],
    lighting: LIGHTING_PRESETS[variantOf(lightingOpt) % LIGHTING_PRESETS.length],
  };
}

/**
 * Categories with no separate geometry/material on a model. The panel for
 * one of these explains the missing asset instead of pretending the option
 * changed the car. Verified against the shipped GLBs' material lists
 * (2027-01-01): the Mazda merges spoiler/mirrors/roof/seats into the body
 * and cabin shells; the coupe/SUV merge the trim pieces too, and the SUV
 * has no interior material at all.
 */
export function unavailableCategories(model: StudioModelKey): ReadonlySet<string> {
  const base = ['spoiler', 'mirrors', 'roof', 'seats'];
  if (model === 'mazda-3-hatchback') return new Set(base);
  const trim = ['grille', 'splitters', 'bumpers', 'exhaust'];
  if (model === 'coupe') return new Set([...base, ...trim]);
  return new Set([...base, ...trim, 'interior']);
}

/**
 * Material-name → stage group, per model. The Mazda GLB ships generic
 * Blender names (Material.023 …), so its groups are recorded explicitly
 * from the file's geometry (2027-01-01: .023 is the 80k-triangle body
 * shell, .040 the glasshouse, .048 the cabin shell, .028 the four tyres,
 * .030 the rims, .043/.046/.050 the emissive lamps, .045/.047 the front
 * fascia, .049/.024 the front lower splitter, .027 the front bumper,
 * .025/.026 the rear diffuser/exhaust surround). The coupe/SUV name their
 * materials, so patterns cover them.
 */
export type MaterialGroup =
  | 'paint'
  | 'glass'
  | 'interior'
  | 'tyre'
  | 'rim'
  | 'lights'
  | 'grille'
  | 'splitter'
  | 'bumper'
  | 'exhaust';

const MAZDA_GROUPS: Record<string, MaterialGroup> = {
  'Material.023': 'paint',
  'Material.040': 'glass',
  'Material.048': 'interior',
  'Material.028': 'tyre',
  'Material.030': 'rim',
  'Material.043': 'lights',
  'Material.046': 'lights',
  'Material.050': 'lights',
  'Material.039': 'lights',
  'Material.045': 'grille',
  'Material.047': 'grille',
  'Material.049': 'splitter',
  'Material.024': 'splitter',
  'Material.027': 'bumper',
  'Material.025': 'exhaust',
  'Material.026': 'exhaust',
};

export function materialGroup(model: string, materialName: string): MaterialGroup | null {
  if (model === 'mazda-3-hatchback') return MAZDA_GROUPS[materialName] ?? null;
  const n = materialName.toLowerCase();
  if (/shadow/.test(n)) return null;
  if (/glass_red|glass_orange|optics/.test(n)) return 'lights';
  if (/glass/.test(n)) return 'glass';
  if (/body/.test(n)) return 'paint';
  if (/interior/.test(n)) return 'interior';
  if (/tire|tyre/.test(n)) return 'tyre';
  if (/alloy|rim/.test(n)) return 'rim';
  if (/wheel/.test(n)) return 'rim';
  return null;
}
