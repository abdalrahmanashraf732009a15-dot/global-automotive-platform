/**
 * What the site shows (order 060 WP57).
 *
 * The store, the cart, the checkout, the orders and the dealer directory are not
 * deleted from this build: they are switched off here, so the pages, the
 * components and the records stay for the phase that brings them back. A surface
 * that is off answers 404 on the web and 410 on the API, and no link points at it.
 *
 * The service centres and the general contact form stay on: the order keeps both.
 */
export const FEATURES = {
  /** Cart, checkout, orders: off. */
  STORE: false,
  /** The dealer directory and "contact dealer": off. */
  DEALERS: false,
  /** Service centres: on. */
  WORKSHOPS: true,
  /** The general contact form: on. */
  CONTACT: true,
  /**
   * The market browser. Off because the site publishes one market (Egypt, order
   * 060 WP55): a page whose whole subject is choosing between markets has nothing
   * to offer once there is no choice, and its records and filters stay here for the
   * phase that adds a second market.
   */
  MARKETS: false,
} as const;

export type FeatureName = keyof typeof FEATURES;

/**
 * Review-only surfaces (META-016 section 5).
 *
 * A surface the order lists as a template but the product has switched off - the
 * dealer directory is the one today - has to be reachable for a design review
 * without changing what production serves. So a deployment may name surfaces in
 * `GAP_REVIEW_SURFACES` (comma-separated, e.g. `DEALERS`), and that turns them on
 * for that deployment only.
 *
 * It cannot turn anything on in production: a `GAP_PHASE=public` build and a
 * Vercel production deployment both ignore the list. Production behaviour is
 * therefore unchanged by construction - the variable is not set there, and it
 * would do nothing if it were.
 */
export const REVIEW_SURFACES_ENV = 'GAP_REVIEW_SURFACES';

/** The surfaces a review deployment asked for, read from its own environment. */
export function reviewSurfaces(env: Record<string, string | undefined> = process.env): Set<string> {
  const raw = (env[REVIEW_SURFACES_ENV] ?? '').trim();
  if (!raw) return new Set();
  if ((env.GAP_PHASE ?? '').trim().toLowerCase() === 'public') return new Set();
  if ((env.VERCEL_ENV ?? '').trim().toLowerCase() === 'production') return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
  );
}

/** True when a surface is switched on: by the product, or by this deployment's
 *  review list. */
export function isOn(
  feature: FeatureName,
  env: Record<string, string | undefined> = process.env,
): boolean {
  return FEATURES[feature] || reviewSurfaces(env).has(feature);
}
