import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { ApiTimeoutError, getAllVehicles, type VehicleSummary } from '@/lib/catalog';
import workshops from '../../data/workshops.json';
import { FeaturedVehicles, type FeaturedItem } from '@/components/FeaturedVehicles';
import { carPhoto } from '@/lib/car-photos';
import { ASSET_HOME_HERO, isDisplayed, type DisplayState } from '@/lib/image-display';
import { displayState } from '@/lib/image-display-db';
import { BrandLogo } from '@/components/BrandLogo';
import { StateBlock } from '@/components/StateBlock';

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

/* The catalogue rows are the API's own shape (VehicleSummary), because the API is
   the only place this page reads a car from. A figure the record does not carry
   stays null and the card draws its dash; nothing is filled in here. */
type CarRow = VehicleSummary;

const HERO_WORKSHOPS = (workshops as unknown as unknown[]).length;

/* The catalogue is the API's, so this page is rendered per request instead of
   being baked at build time. A build used to succeed without an API only because
   the page read a committed file; baking an "unavailable" home page into the
   deploy would be worse than rendering it when someone asks. When the API is down
   at request time the page keeps its hero and draws the catalogue's state where
   the catalogue would be: a 500 replaced the whole page, including the parts that
   never needed the API, and told a visitor nothing. The failure is logged at
   error level, so an outage leaves a trace instead of a page that looks empty. */
export const dynamic = 'force-dynamic';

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
  return carPhoto(car.imageKey ?? null, display);
}

/* The four cards the frame draws are deliberately varied: a low sports body, a
 * big SUV, something tall, then a sedan, and no two of them from the same
 * marque while the catalogue can manage it. The row is chosen by body shape and
 * fuel from the records themselves, not by row order, so it keeps its variety as
 * rows arrive. A shape the catalogue does not hold yet falls through to the next
 * car that is not already on the row. */
const SHAPES: { name: string; test: (c: CarRow) => boolean }[] = [
  { name: 'electrified', test: (c) => /electric|hybrid/i.test(c.fuelType ?? '') },
  { name: 'suv', test: (c) => /suv|crossover/i.test(c.bodyStyle ?? '') },
  { name: 'mpv', test: (c) => /mpv|van|minivan/i.test(c.bodyStyle ?? '') },
  { name: 'sedan', test: (c) => /sedan/i.test(c.bodyStyle ?? '') },
];

/* The shape a card shows, as the catalogue records it. The band's rule is that no
 * two cards show the same shape, so the row reads as four different cars rather
 * than four SUVs: the body type decides, never the name. */
function bodyKey(car: CarRow): string {
  const b = `${car.bodyStyle ?? ''}`.toLowerCase();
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
    /* The row takes the first record of the shape: one market is published
       (order 060 WP55), so there is no second record to prefer. */
    const hit = pool[0];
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
  const states = await getTranslations('states');

  const hero = HERO[locale === 'ar' ? 'rtl' : 'ltr'];
  /* The display state comes from the database, one read per request (order 027).
     The hero frame is the owner's own render, displayed since his decision of
     2026-12-14; the band keeps its stage and its copy either way. */
  const display = await displayState();
  const heroShown = isDisplayed(display, ASSET_HOME_HERO) || isDisplayed(display, 'img-home-hero');

  /* The catalogue is the API's, read once for this request: the hero's counts,
     the brand row, the body and market selects and the featured band all read the
     same list, so none of them can disagree with the catalogue a visitor opens
     next. A row the API does not return is not on this page. */
  /* The read is caught here rather than left to the error boundary, for the same
     reason the catalogue page catches it: an API that cannot answer is a state
     this page can draw, and a page that throws takes the hero, the search and the
     navigation down with it. The two counts below print the dash a card prints
     for a figure the record does not carry, because a zero would read as "the
     catalogue holds no cars", which is a different fact from "it did not answer". */
  let vehicles: CarRow[] = [];
  let catalogueDown = false;
  let catalogueTimedOut = false;
  try {
    vehicles = await getAllVehicles();
  } catch (error) {
    catalogueDown = true;
    catalogueTimedOut = error instanceof ApiTimeoutError;
    console.error(`home: the catalogue did not answer (${(error as Error).message})`);
  }
  const heroCars = catalogueDown ? null : vehicles.length;
  const heroBrands = catalogueDown ? null : new Set(vehicles.map((v) => v.make)).size;

  const brands = topMarques(vehicles, 8);
  const bodies = [...new Set(vehicles.map((v) => v.bodyStyle).filter(Boolean))] as string[];

  /* The frame's band is one row of four cards, chosen for variety; the rest of
     the catalogue sits behind View All. */
  const featured: FeaturedItem[] = pickFeatured(vehicles, 4).map((car) => ({
    id: car.id,
    name: `${car.make} ${car.model}`,
    body: car.bodyStyle ?? null,
    photo: photoOf(car, display),
    powerHp: car.powerHp ?? null,
    zeroToHundred: car.acceleration0To100 ?? null,
    drive: car.drivetrainName ?? null,
    /* The engine name the record states, which the chip prefers over the fuel
       when the car has no 0-100 time (0041 restores the field). */
    engine: car.engineName ?? null,
    fuel: car.fuelType ?? null,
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
                visitor types and one for the body, then the button. It is a plain
                GET form to /cars, so it works without JavaScript and every filter
                it offers is one the catalogue can apply. It offers no price and no
                region (order 060 WP55/WP56): the site publishes one market and no
                amount, so neither control could narrow anything. */}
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
                  <b>{heroCars ?? ui('notAvailable')}</b>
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
                  <b>{heroBrands ?? ui('notAvailable')}</b>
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

      {/* The catalogue did not answer: the page keeps everything that does not
          need it and says where the catalogue would be. The wording is the same
          state the catalogue page draws, so one outage reads one way across the
          site; the retry link reloads this page rather than sending the visitor
          to a different one. */}
      {catalogueDown ? (
        <section className="wrap">
          <StateBlock
            kind="unavailable"
            title={catalogueTimedOut ? states('timeoutTitle') : states('unavailableTitle')}
            body={catalogueTimedOut ? states('timeoutBody') : states('unavailableBody')}
            hint={states('unavailableHint')}
            actions={
              <Link className="btn primary" href={`/${locale}`}>
                {states('retry')}
              </Link>
            }
          />
        </section>
      ) : null}

      {/* Explore by brand: the frame's eight slots. Each slot is the marque's own
          vector mark from Wikimedia Commons, drawn in one ink; a marque with no
          clean vector falls back to its name set as a wordmark. The licence table
          records every file (owner decision, 2026-12-10). */}
      {catalogueDown ? null : (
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
      )}

      {/* Featured vehicles: the frame's band under the brands */}
      {!catalogueDown && featured.length > 0 ? (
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
          }}
        />
      ) : null}
    </>
  );
}
