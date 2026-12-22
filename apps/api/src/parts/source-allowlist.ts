/**
 * Which source name a visitor may see, and which one stays out of the response.
 *
 * `data_sources.name` is free text written by whoever imported the row, so it
 * cannot reach a page as it stands: a row created by a fixture, a preview or a
 * test names its source "Fixture preview catalogue", and that is not a source a
 * visitor should be shown.
 *
 * Two rules, both enforced here rather than in a page:
 *   - a name that says it is a fixture, a preview, a test, a dummy, a sample or a
 *     placeholder is never shown, whatever URL the row carries;
 *   - a name is shown only when its row cites one of the catalogues below, matched
 *     on the URL's host. The URL is the identity of a source (migration 0010 made
 *     `data_sources.url` unique for exactly that reason), and these two entries are
 *     the only parts catalogues this repository has read.
 *
 * A row whose source is not on this list is not hidden: the part is published and
 * still listed, and its source line is left out. A source name nobody approved is
 * worse than no source name.
 */
export interface ApprovedCatalogue {
  /** The host of the catalogue's own URL, lower case. */
  host: string;
  /** What the catalogue is, so a reviewer can check this entry. */
  catalogue: string;
  url: string;
}

export const APPROVED_CATALOGUES: readonly ApprovedCatalogue[] = [
  {
    host: 'www.ate-brakes.com',
    catalogue: 'ATE drum brakes catalogue 2026, and the ATE wear parts catalogue 2017',
    url: 'https://www.ate-brakes.com/media/6559/catalogue-ate-drum-brakes-trommelbremsen-2026.pdf',
  },
  {
    host: 'www.ngkntk.com',
    catalogue: 'NGK spark plug and glow plug catalogue 2026-2027',
    url: 'https://www.ngkntk.com/fileadmin/general_content_all_countries/catalogues/2026/ngk_catalogue_sparkplugglowplug_2026-2027_en.pdf',
  },
];

/** A name that says, in its own words, that it is not a real source. */
const NOT_A_SOURCE = /(fixture|preview|dummy|sample|placeholder|\btest\b|\btesting\b)/i;

/**
 * The name to show for a row, or null when the row may not name its source.
 * Null is not an error: the caller leaves the source line out.
 */
export function publicSourceName(name: string | null, url: string | null): string | null {
  if (!name) return null;
  const trimmed = name.trim();
  if (!trimmed) return null;
  if (NOT_A_SOURCE.test(trimmed)) return null;
  if (!url) return null;
  let host: string;
  try {
    host = new URL(url).host.toLowerCase();
  } catch {
    return null;
  }
  const approved = APPROVED_CATALOGUES.some((entry) => entry.host === host);
  return approved ? trimmed : null;
}
