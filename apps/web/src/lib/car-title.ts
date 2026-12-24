/**
 * One car, one title, for the places that carry it as plain text.
 *
 * The <title>, the JSON-LD `name` and the image `alt` each spelled the year, the
 * make and the model on their own: two of them with a filter-and-join, and the
 * JSON-LD name with a template literal that printed a missing part as the word
 * "null". This module is now their one definition: one string, one space between
 * the parts, a part the record does not carry left out rather than printed.
 *
 * The <h1> does not use it: the heading keeps the year in its own
 * <span className="car-year">, whose colour and weight stay as they are, and the
 * space between the name and that span is a real space character in the markup
 * (see the heading's own test).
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
