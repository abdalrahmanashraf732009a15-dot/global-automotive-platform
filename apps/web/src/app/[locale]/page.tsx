import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import catalogue from '../../data/cars-pass.json';
import { FeaturedVehicles, type FeaturedItem } from '@/components/FeaturedVehicles';

/* The approved information architecture, in the approved order:
 * 01 hero · 02 catalog · 03 studio · 04 modifications · 05 garage · 06 footer.
 * The footer is rendered by the locale layout so every route shares it.
 *
 * This page is built against the owner's ref-01 frame, and the frame decides the
 * shape: the copy on the reading side of a dark stage, a fixed three-figure band
 * under the buttons, eight marque slots, and four cards that carry four things
 * only. Where a figure is not in a car's record the card prints a dash, and the
 * band's three figures are the frame's own copy rather than counts of anything.
 */

type CarRow = {
  id: string;
  make: string;
  model: string;
  trim: string;
  year: number;
  body: string;
  market: string;
  engine: { name?: string | null } | null;
  power_hp: number | null;
  power_hp_display?: number | null;
  acceleration_0_100_s: number | null;
  drivetrain: string | null;
  fuel_type: string | null;
  price: { amount: number; currency: string } | null;
  image: string | null;
};

const CARS = (catalogue as unknown as { cars: CarRow[] }).cars;

/* The eight slots the frame draws, filled by the marques that actually hold the
 * most cars: count first, then alphabetical by name so a tie never depends on
 * the order the records arrive in. Nothing is listed by hand, so the row stays
 * correct as rows are added and its layout never shifts. */
function topMarques(cars: CarRow[], slots: number): string[] {
  const counts = new Map<string, number>();
  for (const car of cars) counts.set(car.make, (counts.get(car.make) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'en'))
    .slice(0, slots)
    .map(([make]) => make);
}

/* The picture the catalogue holds for a car. The record's own file name, served
 * from /cars. A row with no picture keeps the card's missing-photo state rather
 * than borrowing another car's frame. */
function photoOf(car: CarRow) {
  const file = car.image?.split('/').pop();
  if (!file) return null;
  return {
    src: `/cars/${file}`,
    alt: `${car.year} ${car.make} ${car.model}`,
    width: 1440,
    height: 810,
  };
}

function priceOf(car: CarRow): string | null {
  if (!car.price) return null;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: car.price.currency,
    maximumFractionDigits: 0,
  }).format(car.price.amount);
}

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

  const brands = topMarques(CARS, 8);
  const bodies = [...new Set(CARS.map((c) => c.body).filter(Boolean))];
  const markets = [...new Set(CARS.map((c) => c.market).filter(Boolean))];

  /* The frame's band is one row of four cards; the rest of the catalogue sits
     behind View All. */
  const featured: FeaturedItem[] = CARS.slice(0, 4).map((car) => ({
    id: car.id,
    name: `${car.make} ${car.model}`,
    body: car.body ?? null,
    photo: photoOf(car),
    powerHp: car.power_hp ?? car.power_hp_display ?? null,
    zeroToHundred: car.acceleration_0_100_s,
    drive: car.drivetrain ?? car.engine?.name ?? car.fuel_type ?? null,
    price: priceOf(car),
  }));

  return (
    <>
      {/* 01 — hero: the dark stage from the frame, with the car on the far side */}
      <section className="hero" aria-labelledby="hero-title">
        <div className="wrap hero-inner">
          <div className="hero-copy">
            <p className="eyebrow">{ui('heroEyebrow')}</p>
            <h1 id="hero-title">
              <span>{ui('heroLine1')}</span>
              <span>{ui('heroLine2')}</span>
              <span>{ui('heroLine3')}</span>
            </h1>
            <p className="lede">{ui('heroLede')}</p>

            {/* The search the frame puts under the copy: one field for what the
                visitor types, then category, price and region, then the button.
                It is a plain GET form to /cars, so it works without JavaScript
                and every filter it offers is one the catalogue can apply. */}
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
                  width={16}
                  height={16}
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
                    {bodies.map((b) => (
                      <option key={b} value={b}>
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
                      <option key={m} value={m}>
                        {m}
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
                  width={16}
                  height={16}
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

            {/* The frame's three figures. They are the band's own copy, not a
                count of the catalogue: the disclosure line in the footer says
                what they are. */}
            <ul className="hero-stats">
              <li>
                <svg
                  className="ico"
                  viewBox="0 0 24 24"
                  width={18}
                  height={18}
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
                  <b>{ui('statVehiclesValue')}</b>
                  <span>{ui('statVehicles')}</span>
                </span>
              </li>
              <li>
                <svg
                  className="ico"
                  viewBox="0 0 24 24"
                  width={18}
                  height={18}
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
                  <b>{ui('statBrandsValue')}</b>
                  <span>{ui('statBrands')}</span>
                </span>
              </li>
              <li>
                <svg
                  className="ico"
                  viewBox="0 0 24 24"
                  width={18}
                  height={18}
                  aria-hidden="true"
                  focusable="false"
                >
                  <path
                    d="M14.7 6.3a3.6 3.6 0 0 1 4.6 4.6l-8 8-3.4.6.6-3.4 8-8Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                  <path
                    d="m4 20 4.5-4.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
                <span>
                  <b>{ui('statWorkshopsValue')}</b>
                  <span>{ui('statWorkshops')}</span>
                </span>
              </li>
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

      {/* Explore by brand: the frame's eight slots. The platform holds no logo
          files and no licence to use the manufacturers' marks, so each slot is a
          drawn monogram over the marque's name (owner decision, 2026-12-10). */}
      <section className="brandrow" aria-labelledby="brands-title">
        <div className="wrap">
          <h2 id="brands-title">{ui('brandsTitle')}</h2>
          <p className="brandrow-lead">{ui('brandsLead')}</p>
          <ul>
            {brands.map((b) => (
              <li key={b}>
                <Link href={`/${locale}/cars?make=${encodeURIComponent(b.toLowerCase())}`}>
                  <span className="brand-glyph" aria-hidden="true">
                    {b.slice(0, 1)}
                  </span>
                  <span className="brand-name">{b}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Featured vehicles: the frame's band under the brands */}
      {featured.length > 0 ? (
        <FeaturedVehicles
          locale={locale}
          items={featured}
          labels={{
            title: ui('featuredTitle'),
            viewAll: ui('featuredViewAll'),
            all: ui('featuredAll'),
            supercars: ui('featuredSupercars'),
            suv: ui('featuredSuv'),
            electric: ui('featuredElectric'),
            luxury: ui('featuredLuxury'),
            sports: ui('featuredSports'),
            viewDetails: ui('viewDetails'),
            noImage: ui('noImage'),
            emptyTab: ui('emptyTab'),
            unitHp: ui('unitHp'),
            zeroToHundred: ui('specZeroToHundred'),
            unitSeconds: ui('unitSeconds'),
            dash: ui('notAvailable'),
          }}
        />
      ) : null}
    </>
  );
}
