/**
 * The studio's asset addresses and the one rule that decides which environment file a
 * connection gets, in one place. The launcher and the viewer both need this: the launcher
 * starts the downloads for the configuration the viewer will open with, and the viewer has
 * to ask for the same URLs or the download it started is wasted.
 */
import { chooseInitialLod, type LodLevel } from './lod-policy';

export type { LodLevel };

export const STUDIO_MODELS = ['coupe', 'suv', 'test_sport_001', 'test_suv_001'] as const;
export type StudioModel = (typeof STUDIO_MODELS)[number];
export type StudioEnv = 'studio' | 'outdoor';
export const LOD_NAMES = ['high', 'medium', 'low'] as const;
export type EnvResolution = '1k' | '512';

export type ConnectionHints = {
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  saveData?: boolean;
};

export function connectionHints(): ConnectionHints | undefined {
  const nav = navigator as Navigator & { connection?: ConnectionHints };
  return nav.connection;
}

export function studioGlbUrl(model: StudioModel, lod: LodLevel): string {
  return `/models/${model}.${LOD_NAMES[lod]}.glb`;
}

export function studioHdriUrl(env: StudioEnv, res: EnvResolution): string {
  const file =
    env === 'studio'
      ? `photo_studio_01_${res}.hdr`
      : `kloofendal_48d_partly_cloudy_puresky_${res}.hdr`;
  return `/hdri/${file}`;
}

/**
 * Which environment file this connection gets.
 *
 * The map is only ever seen blurred (backgroundBlurriness 0.4) behind a tone-mapped body,
 * and it is the largest single item in the wait for a first frame: the 512 studio map is
 * 50 KB against 1.6 MB for the 1k, the outdoor one 193 KB against 1.4 MB. A metered or slow
 * link gets the small one; a fast link keeps the 1k and sees no difference at all.
 */
export function envResolutionFor(conn: ConnectionHints | undefined): EnvResolution {
  if (conn?.saveData) return '512';
  const t = conn?.effectiveType;
  if (t === 'slow-2g' || t === '2g' || t === '3g') return '512';
  return '1k';
}

export type StudioConfig = {
  model: StudioModel;
  lod: LodLevel;
  env: StudioEnv;
  envRes: EnvResolution;
};

/**
 * The configuration the viewer will open with: the query string first (the design saved in
 * the URL), then the device policy for anything the URL does not name.
 */
export function initialStudioConfig(search: string): StudioConfig {
  const q = new URLSearchParams(search);
  const v = q.get('v');
  const model: StudioModel = (STUDIO_MODELS as readonly string[]).includes(v ?? '')
    ? (v as StudioModel)
    : 'coupe';
  const conn = connectionHints();
  const l = q.get('l');
  const lod: LodLevel =
    l === '0' || l === '1' || l === '2'
      ? (Number(l) as LodLevel)
      : chooseInitialLod({
          deviceMemory: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
          hardwareConcurrency: navigator.hardwareConcurrency,
          effectiveType: conn?.effectiveType,
          saveData: conn?.saveData,
        });
  const env: StudioEnv = q.get('e') === 'outdoor' ? 'outdoor' : 'studio';
  return { model, lod, env, envRes: envResolutionFor(conn) };
}
