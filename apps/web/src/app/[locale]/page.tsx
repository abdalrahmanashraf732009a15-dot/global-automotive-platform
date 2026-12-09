import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { FeaturedVehicles } from '@/components/FeaturedVehicles';
import { listVehicles, getVehicle } from '@/lib/api';
import { vehiclePhoto } from '@/lib/vehicle-photos';

/* The approved information architecture, in the approved order:
 * 01 hero · 02 catalog · 03 studio · 04 modifications · 05 garage · 06 footer.
 * The footer is rendered by the locale layout so every route shares it.
 *
 * The hero follows the owner's reference design: a dark stage, the headline and
 * the search on the reading side, and the car photograph beside it. The photo is
 * the owner's own frame (1916x821 desktop, 1429x1100 mobile), mirrored for
 * Arabic so the car sits away from the copy.
 */

const HERO = {
  rtl: { desktop: '/images/hero/hero-rtl-desktop', mobile: '/images/hero/hero-rtl-mobile' },
  ltr: { desktop: '/images/hero/hero-ltr-desktop', mobile: '/images/hero/hero-ltr-mobile' },
} as const;

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('werks');
  const ui = await getTranslations('ui');

  const hero = HERO[locale === 'ar' ? 'rtl' : 'ltr'];
  const cardDemo = (await import(`../../../messages/${locale}.json`)).default as {
    homeDemo: { make: string; price: string; hp: string; zeroToHundred: string; range: string }[];
  };

  /* The catalogue is read once for the featured band and the brand row. A
     failing API leaves both bands out rather than breaking the page: the rest of
     the home page is static and must still render. */
  let vehicles: Awaited<ReturnType<typeof listVehicles>>['items'] = [];
  try {
    vehicles = (await listVehicles()).items;
  } catch {
    vehicles = [];
  }
  /* Every car's record is read, not only the four on show: the third figure
     counts the data sources behind the whole catalogue, and reading four would
     quietly shrink it. */
  const details = await Promise.all(
    vehicles.slice(0, 8).map((v) => getVehicle(v.id).catch(() => null)),
  );
  /* The reference's band is one row of four cards; the rest of the catalogue
     sits behind View All. */
  const featured = vehicles.slice(0, 4).map((v, i) => {
    const d = details[i];
    return {
      id: v.id,
      make: v.make,
      model: v.model,
      year: v.year,
      trim: v.trim,
      bodyStyle: v.bodyStyle,
      powerHp: (d?.engine?.powerHp as number | undefined) ?? null,
      torqueNm: (d?.engine?.torqueNm as number | undefined) ?? null,
      displacementCc: (d?.engine?.displacementCc as number | undefined) ?? null,
      /* The car's own illustrative render, and the same plain description the
         catalogue uses. A car with none keeps the card's missing-photo state. */
      photo: vehiclePhoto(v),
    };
  });
  /* The marques the row shows are the ones the catalogue actually holds, in the
     order the catalogue returns them. Nothing is listed that has no record. */
  const makes = [...new Set(vehicles.map((v) => v.make))];
  /* The regions the search offers are the ones the cars' own market records
     carry, so the filter never lists a market the catalogue has nothing in. */
  const marketNames: Record<string, string> = { US: ui('regionUS'), EU: ui('regionEU') };
  const markets = [...new Set(details.map((d) => d?.market).filter(Boolean))].map((code) => ({
    code: code as string,
    name: marketNames[code as string] ?? (code as string),
  }));
  /* The third number is counted, not claimed: it is how many distinct data
     sources the records behind these cars actually cite. A printed "100%" was a
     coverage claim with no definition behind it (owner audit, 2026-12-09). */
  const sourceCount = new Set(
    details.flatMap((d) => (d?.sources ?? []).map((src) => src.name).filter(Boolean)),
  ).size;

  return (
    <>
      {/* 01 — hero: the dark stage from the reference design */}
      <section className="hero" aria-labelledby="hero-title">
        <div className="wrap hero-inner">
          <div className="hero-copy">
            <p className="eyebrow">{ui('heroEyebrow')}</p>
            <h1 id="hero-title">{ui('heroTitle')}</h1>
            <p className="lede">{ui('heroLede')}</p>

            {/* The search the reference puts under the copy: one field for what
                the visitor types, then category, price and region, then the
                button. It is a plain GET form to /cars, so it works without
                JavaScript and every filter it offers is one the catalogue can
                actually apply. */}
            <form
              className="hero-search"
              action={`/${locale}/cars`}
              method="get"
              role="search"
              aria-label={ui('searchLabel')}
            >
              <label className="hs-q">
                <span className="sr-only">{ui('searchPlaceholder')}</span>
                <svg
                  className="ico"
                  viewBox="0 0 24 24"
                  width={18}
                  height={18}
                  aria-hidden="true"
                  focusable="false"
                >
                  <circle
                    cx="11"
                    cy="11"
                    r="7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  />
                  <path
                    d="m16.2 16.2 4.3 4.3"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
                <input type="search" name="q" placeholder={ui('searchPlaceholder')} />
              </label>
              <div className="hs-row">
                <label className="hs-field">
                  <span className="sr-only">{ui('searchCategory')}</span>
                  <select name="body" defaultValue="">
                    <option value="">{ui('searchCategory')}</option>
                    {[...new Set(vehicles.map((v) => v.bodyStyle).filter(Boolean))].map((b) => (
                      <option key={b as string} value={b as string}>
                        {b}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="hs-field">
                  <span className="sr-only">{ui('searchPrice')}</span>
                  <select name="price" defaultValue="">
                    <option value="">{ui('searchPrice')}</option>
                    <option value="under-50">{ui('priceUnder50')}</option>
                    <option value="50-100">{ui('price50to100')}</option>
                    <option value="over-100">{ui('price100plus')}</option>
                  </select>
                </label>
                <label className="hs-field">
                  <span className="sr-only">{ui('searchRegion')}</span>
                  <select name="market" defaultValue="">
                    <option value="">{ui('searchRegion')}</option>
                    {markets.map((m) => (
                      <option key={m.code} value={m.code}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="hs-submit"
                  type="submit"
                  aria-label={ui('searchSubmit')}
                  data-label={ui('searchSubmit')}
                >
                  <svg
                    className="ico"
                    viewBox="0 0 24 24"
                    width={20}
                    height={20}
                    aria-hidden="true"
                    focusable="false"
                  >
                    <circle
                      cx="11"
                      cy="11"
                      r="7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                    />
                    <path
                      d="m16.2 16.2 4.3 4.3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.9"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>
            </form>

            <div className="actions">
              <Link className="btn primary" href={`/${locale}/cars`}>
                {ui('ctaExplore')}
                <svg
                  className="chev"
                  viewBox="0 0 24 24"
                  width={18}
                  height={18}
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M4 12h15m-6-6 6 6-6 6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>
              <Link className="btn ghost" href={`/${locale}/about`}>
                {ui('ctaDiscover')}
              </Link>
            </div>

            {/* The three figures are the catalogue's own counts: the cars it
                holds, the marques they come from, and the data sources their
                records cite. Nothing here is a coverage claim. */}
            <ul className="hero-stats">
              <li>
                <svg
                  className="ico"
                  viewBox="0 0 24 24"
                  width={22}
                  height={22}
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M3 15.5h18M5 15.5 7 9h10l2 6.5M6.5 19h2M15.5 19h2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>
                  <b>{vehicles.length}</b>
                  <span>{ui('statModels')}</span>
                </span>
              </li>
              <li>
                <svg
                  className="ico"
                  viewBox="0 0 24 24"
                  width={22}
                  height={22}
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M12 3.5 19 6v5.5c0 4-3 7.2-7 9-4-1.8-7-5-7-9V6z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>
                  <b>{makes.length}</b>
                  <span>{ui('statBrands')}</span>
                </span>
              </li>
              {sourceCount > 0 ? (
                <li>
                  <svg
                    className="ico"
                    viewBox="0 0 24 24"
                    width={22}
                    height={22}
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path
                      d="M12 4c3.6 0 6.5 2 6.5 4.5S15.6 13 12 13 5.5 11 5.5 8.5 8.4 4 12 4Zm6.5 4.5v7c0 2.5-2.9 4.5-6.5 4.5s-6.5-2-6.5-4.5v-7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                    />
                  </svg>
                  <span>
                    <b>{sourceCount}</b>
                    <span>{ui('statSources')}</span>
                  </span>
                </li>
              ) : null}
            </ul>
          </div>

          <div className="hero-media">
            <picture>
              <source
                media="(max-width: 900px)"
                sizes="100vw"
                srcSet={`${hero.mobile}-780.webp 780w, ${hero.mobile}-1000.webp 1000w`}
                type="image/webp"
              />
              <source srcSet={`${hero.desktop}.webp`} type="image/webp" />
              <img
                className="hero-photo"
                src={`${hero.desktop}.jpg`}
                alt={t('hero.artAlt')}
                width={1916}
                height={821}
                decoding="async"
                fetchPriority="high"
              />
            </picture>
          </div>
        </div>
      </section>

      {/* Explore by brand: the reference's band, with the marques the catalogue
          actually holds. The wordmarks stand in for logo files the platform does
          not have and has no licence to use (owner decision, 2026-12-10). */}
      <section className="brandrow" aria-labelledby="brands-title">
        <div className="wrap">
          <h2 id="brands-title">{ui('brandsTitle')}</h2>
          <p className="brandrow-lead">{ui('brandsLead')}</p>
          <ul>
            {makes.map((b) => (
              <li key={b}>
                <Link href={`/${locale}/cars?make=${encodeURIComponent(b.toLowerCase())}`}>
                  <span className="brand-wordmark">{b}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Featured vehicles: the band the reference design puts under the brands */}
      {featured.length > 0 ? (
        <FeaturedVehicles
          locale={locale}
          items={featured}
          demo={cardDemo.homeDemo}
          labels={{
            title: ui('featuredTitle'),
            viewAll: ui('featuredViewAll'),
            notAvailable: ui('notAvailable'),
            unitHp: ui('unitHp'),
            zeroToHundred: ui('specZeroToHundred'),
            specRange: ui('specRange'),
            cardBy: ui('cardBy'),
            exampleRating: ui('exampleRating'),
            exampleReviews: ui('exampleReviews'),
            exampleTag: ui('exampleTag'),
            exampleNote: ui('exampleNote'),
            ratingLabel: ui('ratingLabel'),
            unitSeconds: ui('unitSeconds'),
            unitKm: ui('unitKm'),
            all: ui('featuredAll'),
            supercars: ui('featuredSupercars'),
            suv: ui('featuredSuv'),
            electric: ui('featuredElectric'),
            luxury: ui('featuredLuxury'),
            sports: ui('featuredSports'),
            viewDetails: ui('viewDetails'),
            priceUnavailable: ui('priceUnavailable'),
            noImage: ui('noImage'),
            emptyTab: ui('emptyTab'),
          }}
        />
      ) : null}
    </>
  );
}
