/**
 * The body filter's four chips on /cars.
 *
 * Three of them print the site's own `ui.body_*` words. SUV does not: `ui.body_suv`
 * says «دفع رباعي», which is a drivetrain, not a body style, and the ruling on the
 * spec labels is that SUV prints in Latin capitals and is isolated. The chip is the one
 * place outside that change where the same word appears, so the exception lives here
 * rather than being spread across the page's message keys — `ui.body_suv` itself is left
 * as it is, because it is also the word the rest of the catalogue reads.
 */

export const BODY_CHIP_KEYS = ['coupe', 'suv', 'sedan', 'hatchback'] as const;
export type BodyChipKey = (typeof BODY_CHIP_KEYS)[number];

export interface BodyChipLabel {
  text: string;
  /** True when the chip must be isolated left-to-right inside Arabic text. */
  ltr: boolean;
}

export function bodyChipLabel(key: BodyChipKey, ui: (key: string) => string): BodyChipLabel {
  if (key === 'suv') return { text: 'SUV', ltr: true };
  return { text: ui(`body_${key}`), ltr: false };
}
