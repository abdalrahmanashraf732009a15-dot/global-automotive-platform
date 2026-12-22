/**
 * What the studio can put on a car, and what it can only describe.
 *
 * Every option in this file is one of two things:
 *
 *   - renderable: the viewer has the asset or the parameter behind it, so choosing it
 *     changes the picture on the screen;
 *   - declared: the category exists in the order, the project has no asset for it, and
 *     `asset` says so. The panel prints `missing` with the file that would be needed
 *     rather than offering a button that changes nothing.
 *
 * The wheels are real: the two aftermarket designs are the GLBs already in
 * apps/web/public/models. Tyres, bumpers, grilles, spoilers, body kits and seats are
 * declared-only, and each one names the asset that would make it real, so a later
 * work package knows exactly what to buy or build.
 */
import type { LightingEnv, WheelDesign } from './studio-config';

export interface WheelOption {
  id: WheelDesign;
  labelKey: string;
  /** The GLB the viewer loads, or null for the wheels that ship with the model. */
  asset: string | null;
}

export const WHEEL_OPTIONS: readonly WheelOption[] = [
  { id: 'original', labelKey: 'studioBuild.wheels.original', asset: null },
  { id: 'aero', labelKey: 'studioBuild.wheels.aero', asset: '/models/wheel-aero.glb' },
  { id: 'spoke', labelKey: 'studioBuild.wheels.spoke', asset: '/models/wheel-spoke.glb' },
] as const;

export interface LightingOption {
  id: LightingEnv;
  labelKey: string;
  /** HDRI the viewer loads for this environment. */
  asset: string;
}

export const LIGHTING_OPTIONS: readonly LightingOption[] = [
  { id: 'studio', labelKey: 'studioBuild.lighting.studio', asset: '/env/studio.hdr' },
  { id: 'outdoor', labelKey: 'studioBuild.lighting.outdoor', asset: '/env/outdoor.hdr' },
] as const;

/**
 * A category the order names and the project cannot render yet.
 *
 * `needs` is the concrete thing that would make it live: a licensed, fitment-keyed part
 * mesh plus the fitment row that says which models accept it. Both are missing, and
 * naming them is the difference between "coming soon" and a truthful "not built".
 */
export interface DeclaredCategory {
  id: string;
  labelKey: string;
  /** A key into `studioBuild.blockedNeeds`, not a message path: the panel looks the label up
   * with this and falls back to it, so a key path here printed "studioBuild.needs.tyres" on
   * the page. */
  needs: string;
}

export const DECLARED_CATEGORIES: readonly DeclaredCategory[] = [
  {
    id: 'tyres',
    labelKey: 'studioBuild.featureNames.tyres',
    needs: 'tyres',
  },
  {
    id: 'bumpers',
    labelKey: 'studioBuild.featureNames.bumpers',
    needs: 'partGeometry',
  },
  {
    id: 'grille',
    labelKey: 'studioBuild.featureNames.grille',
    needs: 'partGeometry',
  },
  {
    id: 'spoiler',
    labelKey: 'studioBuild.featureNames.spoiler',
    needs: 'partGeometry',
  },
  {
    id: 'bodyKits',
    labelKey: 'studioBuild.featureNames.bodyKits',
    needs: 'partGeometry',
  },
  {
    id: 'seatsTrim',
    labelKey: 'studioBuild.featureNames.seatsTrim',
    needs: 'seatGeometry',
  },
] as const;

/**
 * The render settings the "realistic render" button asks the viewer for.
 *
 * The render is the same scene at the highest quality the device will take, drawn once
 * at `pixelRatio` and exported as PNG. `pixelRatio` is capped at 2 because the studio
 * canvas already runs at the device ratio on a high-quality device, and a 4x canvas on
 * a phone runs out of GPU memory before it finishes a frame.
 */
export const RENDER_SETTINGS = {
  pixelRatio: 2,
  shadows: true,
  /** Long enough for the environment map and the wheel swap to have landed. */
  settleMs: 400,
} as const;
