import type { MetadataRoute } from 'next';
import { listVehicles } from '@/lib/api';
import { listMarkets } from '@/lib/markets';
import { routing } from '@/i18n/routing';

/** The site's own address. Same variable the layout uses for metadataBase, so a canonical URL
 *  and a sitemap entry never disagree. */
const BASE = () => (process.env.SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

/** The API's maximum page size. The catalogue is read a page at a time so the sitemap does not
 *  depend on the whole list fitting in one response. */
const PAGE = 100;

/** Every page a visitor can reach, in both locales, with the other locale as an alternate.
 *
 *  Two rules:
 *   * a car detail page is listed only if the catalogue returned it, so a removed car does not
 *     stay in the sitemap;
 *   * a market page is listed only when that market has rows. Kuwait, Qatar, Bahrain and Oman
 *     are in scope but empty, and an empty market page is a thin page, not a destination.
 *
 *  If the API is unreachable while this is generated, the static pages are still listed and
 *  the build does not fail; a sitemap missing its detail pages is better than no site. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = BASE();
  const entries: MetadataRoute.Sitemap = [];

  const add = (path: string, priority: number, changeFrequency: 'daily' | 'weekly' | 'monthly') => {
    const languages = Object.fromEntries(
      routing.locales.map((locale) => [locale, `${base}/${locale}${path}`]),
    );
    for (const locale of routing.locales) {
      entries.push({
        url: `${base}/${locale}${path}`,
        changeFrequency,
        priority,
        alternates: { languages },
      });
    }
  };

  add('', 1, 'weekly');
  add('/cars', 0.9, 'daily');

  try {
    const seen = new Set<string>();
    for (let skip = 0; skip < 5000; skip += PAGE) {
      const page = await listVehicles({ take: PAGE, skip: skip || undefined });
      for (const v of page.items) seen.add(v.id);
      if (page.items.length < PAGE) break;
    }
    for (const id of seen) add(`/cars/${id}`, 0.7, 'weekly');
  } catch {
    // The catalogue was unreachable: list the pages that do not depend on it.
  }

  try {
    const markets = await listMarkets();
    for (const m of markets) {
      if (!m.inScope || !m.hasData) continue;
      add(`/cars/market/${m.code.toLowerCase()}`, 0.6, 'weekly');
    }
  } catch {
    // Same: a market page that cannot be checked is left out rather than guessed at.
  }

  return entries;
}
