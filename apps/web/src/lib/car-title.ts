/**
 * One car, one title.
 *
 * The year, the make and the model were spelled in four places — the <title>, the
 * JSON-LD `name`, the image alt text and the page's <h1> — each with its own
 * filter-and-join. The <h1> also split it across two elements: a <bdi> holding the
 * name and a separate <span class="car-year"> holding the year. That span sat
 * flush against the <bdi> on the Arabic page, so the heading drew
 * "Alfa Romeo Tonale2022" with the year glued to the model, and the four
 * spellings could drift apart.
 *
 * This module is now the only definition. It returns the whole title as one
 * string with one space between the parts, which the <h1> renders inside a
 * single <bdi>: one run to the bidi algorithm, so the year and the name cannot
 * be pulled apart by the direction of the line.
 *
 * A part the record does not carry is left out rather than printed as an empty
 * hole, the same way the rest of the page states a missing figure.
 */
export type CarTitleParts = {
  year?: number | string | null;
  make?: string | null;
  model?: string | null;
};

export function carTitle({ year, make, model }: CarTitleParts): string {
  const parts = [year, make, model]
    .map((part) => (part == null ? '' : String(part).trim()))
    .filter((part) => part !== '');
  return parts.join(' ');
}
