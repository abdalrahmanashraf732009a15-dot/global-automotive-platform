/**
 * One car, one title, for the places that carry it as plain text.
 *
 * The <title>, the JSON-LD `name` and the image `alt` each spelled the year, the
 * make and the model with their own filter-and-join, so the three could drift
 * apart. This module is now their one definition: one string, one space between
 * the parts, a part the record does not carry left out rather than printed as an
 * empty hole.
 *
 * The <h1> does not use it: the heading keeps the year in its own
 * <span class="car-year"> so the design's dimmed, semibold year stays exactly as
 * it was drawn, and the space between the name and that span is a real space
 * character in the markup (see the heading's regression test).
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
