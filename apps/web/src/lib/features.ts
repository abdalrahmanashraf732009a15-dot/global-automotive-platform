/**
 * What the site shows (order 060 WP57).
 *
 * The store, the cart, the checkout, the orders and the dealer directory are not
 * deleted from this build: they are switched off here, so the pages, the
 * components and the records stay for the phase that brings them back. A surface
 * that is off answers 404 on the web and 410 on the API, and no link points at it.
 *
 * The service centres and the general contact form stay on by default, but
 * mirror the API kill switches: FEATURE_WORKSHOPS=false / FEATURE_CONTACT=false
 * closes the web surface too, not only an API route the page may not call.
 */
function envFeature(name: string): boolean {
  return (process.env[name] ?? '').trim().toLowerCase() !== 'false';
}
export const FEATURES = {
  /** Cart, checkout, orders: off. */
  STORE: false,
  /** The dealer directory and "contact dealer": off. */
  DEALERS: false,
  /** Service centres: on. */
  get WORKSHOPS() {
    return envFeature('FEATURE_WORKSHOPS');
  },
  /** The general contact form: on. */
  get CONTACT() {
    return envFeature('FEATURE_CONTACT');
  },
  /**
   * The market browser. Off because the site publishes one market (Egypt, order
   * 060 WP55): a page whose whole subject is choosing between markets has nothing
   * to offer once there is no choice, and its records and filters stay here for the
   * phase that adds a second market.
   */
  MARKETS: false,
} as const;

export type FeatureName = keyof typeof FEATURES;

/** True when a surface is switched on. */
export function isOn(feature: FeatureName): boolean {
  return FEATURES[feature];
}
