/**
 * The feature flags that decide whether a hidden surface answers at all
 * (order 060 WP57).
 *
 * The store, the cart, the checkout, the orders and the dealer directory are not
 * deleted from this build: they are switched off, so the code, the routes and the
 * records stay for the phase that brings them back. The switch is read from the
 * environment once per request, so a deployment turns a surface on by setting the
 * flag rather than by shipping a different build.
 *
 * The defaults are the order's own: store off, dealers off, the service centres
 * and the general contact form on.
 */
import { isProductionDeployment } from '../config/surface-flags';

export type FeatureName =
  'FEATURE_STORE' | 'FEATURE_DEALERS' | 'FEATURE_WORKSHOPS' | 'FEATURE_CONTACT';

export interface Features {
  /** Cart, checkout, orders, payments. */
  store: boolean;
  /** The dealer directory and "contact dealer". */
  dealers: boolean;
  /** Service centres, which stay visible. */
  workshops: boolean;
  /** The general contact form, which stays visible. */
  contact: boolean;
}

/** What a flag is when the environment says nothing (order 060 WP57.4). */
export const FEATURE_DEFAULTS: Readonly<Features> = {
  store: false,
  dealers: false,
  workshops: true,
  contact: true,
};

function read(name: FeatureName, fallback: boolean): boolean {
  const raw = process.env[name];
  /* Only the two words a deployment writes mean anything; an unset flag, an empty
     one or a typo falls back to the default instead of turning a surface on. */
  if (raw === undefined) return fallback;
  const value = raw.trim().toLowerCase();
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

/** The flags as this process reads them right now. */
export function features(): Features {
  /* Store/dealers are hidden surfaces, not production switches: a variable
     on a production deployment must not open them. Opening either needs a
     deliberate code/decision change, as with the other closed surfaces. */
  const production = isProductionDeployment(process.env);
  return {
    store: !production && read('FEATURE_STORE', FEATURE_DEFAULTS.store),
    dealers: !production && read('FEATURE_DEALERS', FEATURE_DEFAULTS.dealers),
    workshops: read('FEATURE_WORKSHOPS', FEATURE_DEFAULTS.workshops),
    contact: read('FEATURE_CONTACT', FEATURE_DEFAULTS.contact),
  };
}
