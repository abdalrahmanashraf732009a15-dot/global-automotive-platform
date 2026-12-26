/**
 * Which source name a visitor may see, and which one stays out of the response.
 *
 * A name is shown only when it is one of the sources registered for import in
 * `scripts/parts/provenance.ts`. That registry is the record of every source this
 * repository has been allowed to read, written when a feed is imported, and a
 * source that is not in it has no business being named on a page. The list below
 * is that registry's names, copied rather than derived because the API package
 * does not import from `scripts/`; `scripts/parts/tests/source-allowlist.test.ts`
 * compares the two and fails when they drift apart.
 *
 * On top of that, a name that says in its own words that it is a fixture, a
 * preview, a test, a dummy, a sample or a placeholder is never shown, even if it
 * were registered: those are words a row writes when it is not describing a real
 * source.
 *
 * A row whose source is not on this list is not hidden. The part is published and
 * still listed; the page says the source is not shown. A source name nobody
 * registered is worse than a source line that admits it is missing.
 */
export const REGISTERED_SOURCE_NAMES: readonly string[] = [
  'Wikipedia (English) - automotive part articles',
  'VISION parts taxonomy (project-generated)',
  'Toyota Egypt - showrooms and service centres',
  'Kia Egypt - dealer and service-centre locator',
  'BMW Egypt - dealer locator',
  'NGK Spark Plug & Glow Plug Catalogue 2026-2027 (Niterra)',
  'Chery Egypt (GB Auto) - Find us',
  'Mitsubishi Egypt (Diamond Motors) - dealer locator',
  'ATE drum brakes catalogue 2026 (AUMOVIO Aftermarket / Continental)',
];

/** A name that says, in its own words, that it is not a real source. */
const NOT_A_SOURCE = /(fixture|preview|dummy|sample|placeholder|\btest\b|\btesting\b)/i;

/**
 * The name to show for a row, or null when the row may not name its source.
 * Null is not an error: the page says the source is not shown.
 */
export function publicSourceName(name: string | null): string | null {
  if (!name) return null;
  const trimmed = name.trim();
  if (!trimmed) return null;
  if (NOT_A_SOURCE.test(trimmed)) return null;
  return REGISTERED_SOURCE_NAMES.includes(trimmed) ? trimmed : null;
}
