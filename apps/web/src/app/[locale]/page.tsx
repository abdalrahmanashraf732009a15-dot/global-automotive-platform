import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { CATALOGUE as catalogue } from '@/lib/catalogue';
import workshops from '../../data/workshops.json';
import { FeaturedVehicles, type FeaturedItem } from '@/components/FeaturedVehicles';
import { carPhoto } from '@/lib/car-photos';
import { ASSET_HOME_HERO, isDisplayed, type DisplayState } from '@/lib/image-display';
import { displayState } from '@/lib/image-display-db';
import { BrandLogo } from '@/components/BrandLogo';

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
  /* 28 of the catalogue's rows state no model year and 7 name no trim, so both
     are read as possibly absent. This page prints neither field, but the row type
     says what the data is rather than what the page happens to use today. */
  trim: string | null;
  year: number | null;
  body: string;
  /** The catalogue's own classification, which the tab and the band both read. */
  body_type: string | null;
  segment: string | null;
  market: string;
  engine: { name?: string | null } | null;
  power_hp: number | null;
  power_hp_display?: number | null;
  acceleration_0_100_s: number | null;
  drivetrain: string | null;
  fuel_type: string | null;
  price: number | null;
  price_currency: string | null;
  price_type: string | null;
  image: string | null;
};

const CARS = (catalogue as unknown as { cars: CarRow[] }).cars;

/* The hero's counts are measured from the same records the rest of the site
   prints, never typed in: the catalogue's own rows, the brands those rows carry,
   and the workshop directory. A visitor who opens the catalogue after the home
   page must see the same numbers. */
const HERO_CARS = CARS.length;
const HERO_BRANDS = new Set(CARS.map((c) => c.make)).size;
const HERO_WORKSHOPS = (workshops as unknown as unknown[]).length;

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
/* The picture comes from the one resolver: it tries the row's key as written,
 * then the same stem with the pipeline's hash suffix, and returns nothing when
 * the file is not there. A miss is the card's neutral placeholder, never a
 * broken image, and never another car's frame. */
function photoOf(car: CarRow, display: DisplayState) {
  return carPhoto(car.image, display);
}

/* The price is the market's own figure with its own currency beside it, exactly
 * as the record publishes it: never converted, never stripped of its currency,
 * never a bare number. A car that asks for a quote says so; a car with no price
 * published keeps the dash. */
function priceOf(car: CarRow): { text: string; muted: boolean } | null {
  if (car.price_type === 'price_on_request') return { text: 'price_on_request', muted: true };
  const priced = car.price_type === 'starting_price' || car.price_type === 'list_price';
  if (!priced || car.price == null || !car.price_currency) return null;
  return {
    text: `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(car.price)} ${car.price_currency}`,
    muted: false,
  };
}

/* The four cards the frame draws are deliberately varied: a low sports body, a
 * big SUV, something tall, then a sedan, and no two of them from the same
 * marque while the catalogue can manage it. The row is chosen by body shape and
 * fuel from the records themselves, not by row order, so it keeps its variety as
 * rows arrive. A shape the catalogue does not hold yet falls through to the next
 * car that is not already on the row. */
const SHAPES: { name: string; test: (c: CarRow) => boolean }[] = [
  { name: 'electrified', test: (c) => /electric|hybrid/i.test(c.fuel_type ?? '') },
  { name: 'suv', test: (c) => /suv|crossover/i.test(c.body ?? '') },
  { name: 'mpv', test: (c) => /mpv|van|minivan/i.test(c.body ?? '') },
  { name: 'sedan', test: (c) => /sedan/i.test(c.body ?? '') },
];

/* The shape a card shows, as the catalogue records it. The band's rule is that no
 * two cards show the same shape, so the row reads as four different cars rather
 * than four SUVs: the body type decides, never the name. */
function bodyKey(car: CarRow): string {
  const b = `${car.body_type ?? ''} ${car.body ?? ''}`.toLowerCase();
  if (b.includes('suv') || b.includes('crossover')) return 'suv';
  if (b.includes('mpv') || b.includes('minivan') || b.includes('van')) return 'mpv';
  if (b.includes('coupe') || b.includes('convertible') || b.includes('roadster')) return 'coupe';
  if (b.includes('hatch')) return 'hatchback';
  if (b.includes('sedan') || b.includes('saloon')) return 'sedan';
  return b.trim() || 'other';
}

function pickFeatured(cars: CarRow[], slots: number): CarRow[] {
  const chosen: CarRow[] = [];
  const marques = new Set<string>();
  const bodies = new Set<string>();
  const take = (test: (c: CarRow) => boolean, uniqueMarque: boolean, uniqueShape = true) => {
    if (chosen.length >= slots) return false;
    const pool = cars.filter(
      (c) =>
        !chosen.includes(c) &&
        test(c) &&
        (!uniqueMarque || !marques.has(c.make)) &&
        (!uniqueShape || !bodies.has(bodyKey(c))),
    );
    /* Within a shape the row prefers the market the other cards are priced in,
       but never at the cost of the variety: a shape only another market holds
       is still taken, and shows its own currency. */
    const hit = pool.find((c) => c.price_currency === 'EGP') ?? pool[0];
    if (!hit) return false;
    chosen.push(hit);
    marques.add(hit.make);
    bodies.add(bodyKey(hit));
    return true;
  };
  /* One shape each: the first shape prefers an electrified car, then the other
     bodies follow, so four cards are four different kinds of car. */
  for (const shape of SHAPES) take(shape.test, true);
  /* Fill any slot a shape could not fill, still on a new shape and a new marque.
     Each loop stops the moment a pass finds nothing to add: a pass that cannot
     add is the end of the catalogue's variety, not a reason to try again. */
  while (chosen.length < slots && take(() => true, true, true));
  /* Then a repeated marque, then a repeated shape, only if the catalogue is too
     narrow to do better. */
  while (chosen.length < slots && take(() => true, true, false));
  while (chosen.length < slots && take(() => true, false, false));
  return chosen.slice(0, slots);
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
  /* The display state comes from the database, one read per request (order 027).
     The hero frame is the owner's own render, displayed since his decision of
     2026-12-14; the band keeps its stage and its copy either way. */
  const display = await displayState();
  const heroShown = isDisplayed(display, ASSET_HOME_HERO) || isDisplayed(display, 'img-home-hero');

  const brands = topMarques(CARS, 8);
  const bodies = [...new Set(CARS.map((c) => c.body).filter(Boolean))];
  const markets = [...new Set(CARS.map((c) => c.market).filter(Boolean))];

  /* The frame's band is one row of four cards, chosen for variety; the rest of
     the catalogue sits behind View All. */
  const featured: FeaturedItem[] = pickFeatured(CARS, 4).map((car) => ({
    id: car.id,
    name: `${car.make} ${car.model}`,
    body: car.body ?? null,
    photo: photoOf(car, display),
    powerHp: car.power_hp ?? car.power_hp_display ?? null,
    zeroToHundred: car.acceleration_0_100_s,
    drive: car.drivetrain ?? null,
    engine: car.engine?.name ?? null,
    fuel: car.fuel_type ?? null,
    price: priceOf(car),
  }));

  return (
    <>
      {/* 01 — hero: the dark stage from the frame, with the car on the far side */}
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-media">
          {heroShown ? (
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
                height={766}
                decoding="async"
                fetchPriority="high"
              />
            </picture>
          ) : null}
        </div>
        <div className="wrap hero-inner">
          <div className="hero-copy">
            <p className="eyebrow">{ui('heroEyebrow')}</p>
            {/* Three lines of copy, each on its own line: the spans are blocks,
                so the heading reads as a stack. The space between them is the
                separator the line breaks stand in for: without it the heading's
                own text runs together as "The world ofautomotive,reimagined."
                for anyone reading it out, selecting it or copying it, in either
                language. The spaces do not change the stacked layout. */}
            <h1 id="hero-title">
              <span>{ui('heroLine1')}</span> <span>{ui('heroLine2')}</span>{' '}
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
                  <span className="sr-only">{ui('searchBody')}</span>
                  <select name="body" defaultValue="">
                    <option value="">{ui('searchBody')}</option>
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
                  <b>{HERO_CARS}</b>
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
                  <b>{HERO_BRANDS}</b>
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
                  <b>{HERO_WORKSHOPS}</b>
                  <span>{ui('statWorkshops')}</span>
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Explore by brand: the frame's eight slots. Each slot is the marque's own
          vector mark from Wikimedia Commons, drawn in one ink; a marque with no
          clean vector falls back to its name set as a wordmark. The licence table
          records every file (owner decision, 2026-12-10). */}
      <section className="brandrow" aria-labelledby="brands-title">
        <div className="wrap">
          <h2 id="brands-title">{ui('brandsTitle')}</h2>
          <p className="brandrow-lead">{ui('brandsLead')}</p>
          <ul>
            {brands.map((b) => (
              <li key={b}>
                <Link href={`/${locale}/cars?make=${encodeURIComponent(b.toLowerCase())}`}>
                  <BrandLogo make={b} />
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
          display={display}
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
            priceOnRequest: ui('priceOnRequest'),
          }}
        />
      ) : null}
    </>
  );
}
