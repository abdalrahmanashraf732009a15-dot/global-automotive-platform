/**
 * One body-style value per shape, whichever way a source printed it.
 *
 * The catalogue stores the label the publisher printed, and publishers do not agree on case:
 * the imported rows hold "SUV" 24 times and "suv" once, "coupe" twice, "hatchback" and
 * "roadster" once each. Grouping on the stored string therefore offered the filter two SUV
 * options, each with a count that was true only for its own spelling, while the filter itself
 * (case-insensitive) returned every SUV for either choice. A reader picked "suv (1)" and got 25
 * cars, or picked "SUV (24)" and got 25. This module is the one place that decides what a
 * printed label means, so the filter and the facet counts cannot disagree.
 *
 * The SQL expression is generated from the same table as the TypeScript function: the filter
 * parameter is canonicalised in TypeScript, the column is canonicalised in SQL, and both read
 * the same alias list. Add a spelling here and both sides learn it.
 */

/** Every spelling seen in the catalogue, mapped to the value the interface offers. */
export const BODY_STYLE_ALIASES: Record<string, string> = {
  sedan: 'Sedan',
  saloon: 'Sedan',
  suv: 'SUV',
  'sports utility vehicle': 'SUV',
  crossover: 'Crossover',
  'crossover suv': 'Crossover',
  hatchback: 'Hatchback',
  mpv: 'MPV',
  'multi purpose vehicle': 'MPV',
  minivan: 'MPV',
  pickup: 'Pickup',
  'pick up': 'Pickup',
  coupe: 'Coupe',
  coupé: 'Coupe',
  roadster: 'Roadster',
  convertible: 'Convertible',
  wagon: 'Wagon',
  'station wagon': 'Wagon',
  estate: 'Wagon',
};

/** `initcap` for the spellings no alias covers: lowercased, then the first letter of every
 *  word raised. Kept identical to the ELSE branch of the SQL below. */
function initcap(text: string): string {
  return text
    .toLowerCase()
    .replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

/** The canonical value for a printed label, or null when there is no label at all. A row that
 *  publishes no body style keeps its null and matches no body-style filter. */
export function canonicalBodyStyle(value: string | null | undefined): string | null {
  const raw = (value ?? '').replace(/\s+/g, ' ').trim();
  if (!raw) return null;
  return BODY_STYLE_ALIASES[raw.toLowerCase()] ?? initcap(raw);
}

/**
 * The same rule in SQL, over the row's own body style (`coalesce(t.body_style, vm.body_style)`,
 * as the summary projection reads it). Used both to count the facet and to match the filter, so
 * "SUV" counts 25 and returns 25.
 */
export const BODY_STYLE_SQL = `CASE lower(btrim(coalesce(t.body_style, vm.body_style, '')))
    WHEN '' THEN NULL
${Object.entries(BODY_STYLE_ALIASES)
  .map(([alias, canonical]) => `    WHEN '${alias}' THEN '${canonical}'`)
  .join('\n')}
    ELSE initcap(btrim(coalesce(t.body_style, vm.body_style)))
  END`;
