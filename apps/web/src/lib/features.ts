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
  /**
   * The community feed (design page 10). Off: there are no member accounts, so
   * the feed has no posts to carry. The page, its messages and its styles stay in
   * the build behind this flag and the address answers 404.
   */
  COMMUNITY: false,
  /** The account settings page (design page 11). Off until accounts are open. */
  ACCOUNT: false,
  /**
   * The sign-up route (design page 21). Off until registration, verification,
   * password recovery, terms/privacy and account deletion are proven end to end.
   */
  SIGNUP: false,
} as const;

export type FeatureName = keyof typeof FEATURES;

/** True when a surface is switched on. */
export function isOn(feature: FeatureName): boolean {
  return FEATURES[feature];
}
