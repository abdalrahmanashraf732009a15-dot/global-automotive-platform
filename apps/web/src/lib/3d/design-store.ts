/**
 * Where a saved design lives (WP7).
 *
 * This phase saves in the browser only. The server-side table (designs_3d) arrives with
 * WP4, and the studio does not call an endpoint that does not exist yet: a save that
 * reports success and stores nothing on the server is worse than one that says where it
 * put the design. When the table lands, persistDesign() is the single place that gains
 * the remote call.
 *
 * A stored design is untrusted input: it may be months old or hand-edited, so it goes
 * through validateConfig on the way back in and an invalid one is replaced, not thrown.
 */
import { validateConfig, type DesignConfig, type Model3D } from './config';

export const DESIGN_STORAGE_KEY = 'vision.studio.design.v1';

export interface StoredDesign {
  config: DesignConfig;
  /** What validateConfig had to replace; empty when the stored design was still valid. */
  errors: string[];
}

function storage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    /* A browser with storage disabled throws on access; the studio still works. */
    return null;
  }
}

export function readStoredDesign(models: readonly Model3D[]): StoredDesign | null {
  const store = storage();
  if (!store) return null;
  const raw = store.getItem(DESIGN_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    const { config, errors } = validateConfig(parsed, models);
    return { config, errors };
  } catch {
    return null;
  }
}

export function writeStoredDesign(config: DesignConfig): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(DESIGN_STORAGE_KEY, JSON.stringify(config));
    return true;
  } catch {
    /* Quota or private-mode refusal: the caller shows the failure instead of claiming a save. */
    return false;
  }
}

export function clearStoredDesign(): void {
  const store = storage();
  if (!store) return;
  try {
    store.removeItem(DESIGN_STORAGE_KEY);
  } catch {
    /* nothing to do: the design was not readable either */
  }
}
