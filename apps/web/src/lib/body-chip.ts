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

/**
 * The chip's text as it reaches the page: a Latin label is wrapped in the isolate
 * characters, an Arabic one is printed as it is.
 *
 * The component used to compose this itself, which left the one thing that matters
 * (the two characters around "SUV") reachable only through a rendered page. The
 * composition lives here so a unit test can state the contract directly.
 */
export function bodyChipText(label: BodyChipLabel): string {
  return label.ltr ? `\u2066${label.text}\u2069` : label.text;
}
