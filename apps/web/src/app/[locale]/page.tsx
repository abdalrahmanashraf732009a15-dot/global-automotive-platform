import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getAllVehiclesResult, type VehicleSummary } from '@/lib/catalog';
import { listCatalogueFacets, listPartTypes } from '@/lib/api';
import { FeaturedVehicles, type FeaturedItem } from '@/components/FeaturedVehicles';
import { carPhoto } from '@/lib/car-photos';
import { ASSET_CARS, ASSET_HOME_HERO, isDisplayed, type DisplayState } from '@/lib/image-display';
import { displayState } from '@/lib/image-display-db';
import { BrandLogo } from '@/components/BrandLogo';
import { BRAND_MARKS } from '@/components/brand-marks';
import { SearchAutocomplete, type SearchSuggestion } from '@/components/SearchAutocomplete';
import { FEATURES } from '@/lib/features';
import { valuesOf } from '@/lib/catalogue-filters';
import { resolveSpecLabel, specLabel } from '@/lib/spec-labels';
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

/* The catalogue is the API's, so this page is rendered per request instead of
   being baked at build time. A build used to succeed without an API only because
   the page read a committed file; baking an "unavailable" home page into the
   deploy would be worse than rendering it when someone asks. When the API is down
   at request time the home page stays up with an honest unavailable state and
   never serves a file or stale counts in its place. */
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
  const v = await getTranslations('vision');
  const states = await getTranslations('states');

  const hero = HERO[locale === 'ar' ? 'rtl' : 'ltr'];
  /* The page's four reads are independent, so they run together and fail
     apart: the display state (order 027; it already fails closed to no
     picture), the catalogue list, the catalogue-wide facets, and the part
     types. One failing must not blank or mislabel the others — in
     particular a facets failure only dashes the hero counts, it does not
     raise the catalogue-unavailable banner over a live catalogue. */
  const [displayAnswer, vehiclesAnswer, facetsAnswer, partTypesAnswer] = await Promise.allSettled([
    displayState(),
    getAllVehiclesResult(),
    listCatalogueFacets(),
    listPartTypes(),
  ]);
  const display: DisplayState = displayAnswer.status === 'fulfilled' ? displayAnswer.value : {};
  const heroShown = isDisplayed(display, ASSET_HOME_HERO) || isDisplayed(display, 'img-home-hero');

  /* The catalogue is the API's, read once for this request: the brand row and
     the featured band read the same list, so neither can disagree with the
     catalogue a visitor opens next. A row the API does not return is not on
     this page, and only this read failing is "catalogue unavailable". */
  const vehicles: VehicleSummary[] =
    vehiclesAnswer.status === 'fulfilled' ? vehiclesAnswer.value.items : [];
  const catalogueUnavailable = vehiclesAnswer.status === 'rejected';
  /* The list walk stops at its cap, so past it the brand row and the featured
     band are chosen from the first slice only. That is stated with the real
     numbers below instead of letting the slice pass for the whole catalogue;
     the hero counts are facets over every vehicle and are not capped. */
  const catalogueCapped = vehiclesAnswer.status === 'fulfilled' && vehiclesAnswer.value.capped;
  const catalogueTotal =
    vehiclesAnswer.status === 'fulfilled' ? vehiclesAnswer.value.total : vehicles.length;
  /* The band's two counts are catalogue-wide, from the facets the API computes over
     every vehicle. Counting this page's list would print the fetch's own ceiling once
     the catalogue passed it, and the band would stop moving while the catalogue grew.
     Models and brands are distinct values, and the label says models: a configuration
     is not a car. No facets, no counts: the band prints its dash. */
  const facets = facetsAnswer.status === 'fulfilled' ? facetsAnswer.value : null;
  const heroCars: number | null = facets ? facets.models.length : null;
  const heroBrands: number | null = facets ? facets.makes.length : null;
  /* Make/model suggestions are not serialized into this page any more:
     every make and model (plus a datalist copy of each) travelled in the
     home HTML for a list most visitors never open. The combobox fetches
     the header search's cached /api/search/suggestions on first focus;
     only the parts group below, which that endpoint does not carry,
     still travels inline. */
  /* Design 11 parts group: real part types with their market names and
     synonyms, from the same types endpoint the market itself uses. No types
     list, no parts group; car search still works. */
  const searchSuggestions: SearchSuggestion[] =
    partTypesAnswer.status === 'fulfilled'
      ? partTypesAnswer.value.map((type) => {
          const name = locale === 'ar' ? type.nameAr : type.nameEn;
          return {
            value: name,
            label: name,
            keywords: (type.synonyms ?? []).join(' '),
            group: 'part' as const,
            href: `/${locale}/parts?q=${encodeURIComponent(name)}`,
            detail: ui('searchPart'),
          };
        })
      : [];

  const brands = topMarques(vehicles, 8);
  /* Body options come from the facets when they answered — catalogue-wide,
     not just this fetch's rows — and from the list itself when they did
     not. Either way they pass through the catalogue page's own reading of
     its `body` field (`valuesOf`: trimmed, at most the API's 32 characters,
     no case-only duplicates), so every option offered here is a value that
     filter will actually apply instead of silently dropping. */
  const bodies = facets
    ? valuesOf(facets.bodies)
    : valuesOf(vehicles.map((v) => v.bodyStyle).filter((v): v is string => Boolean(v)));
  /* Display label only: the submitted/filter value stays the record's
     own body string, but «sedan»/«suv» are not Arabic page words. */
  const bodyLabel = (b: string) =>
    resolveSpecLabel(specLabel('body', b, locale === 'ar' ? 'ar' : 'en'), ui)?.text ?? b;

  /* The frame's band is one row of four cards, chosen for variety; the rest of
     the catalogue sits behind View All. */
  const featured: FeaturedItem[] = pickFeatured(vehicles, 4).map((car) => ({
    id: car.id,
    name: `${car.make} ${car.model}`,
    make: car.make,
    model: car.model,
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
        {/* Approved hero backdrop: a CSS wireframe globe over a fine grid.
            It is decoration behind the copy, never a layout column, so an
            absent hero photograph folds away instead of leaving an empty
            half (desktop) or an empty block (mobile). */}
        <div className="hero-globe" aria-hidden="true" />
        {heroShown ? (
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
                height={766}
                decoding="async"
                fetchPriority="high"
              />
            </picture>
          </div>
        ) : null}
        <div className="wrap hero-inner">
          <div className="hero-copy">
            <p className="eyebrow">{ui('heroEyebrow')}</p>
            {/* Two lines, as approved: each span is a block line, and the
                space between them is the separator the line break stands
                in for when the heading is read out or copied. */}
            <h1 id="hero-title">
              <span>{ui('heroLine1')}</span>{' '}
              <span>
                {ui('heroLine2')} {ui('heroLine3')}
              </span>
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
                <SearchAutocomplete
                  id="vision-hero-search"
                  name="q"
                  placeholder={ui('searchPlaceholder')}
                  maxLength={64}
                  dir="auto"
                  suggestions={searchSuggestions}
                  lazySuggestionsUrl="/api/search/suggestions"
                  makeLabel={ui('searchMake')}
                  modelLabel={ui('searchModel')}
                  recentLabel={ui('recentSearches')}
                  clearLabel={ui('clearRecentSearches')}
                  clearInputLabel={ui('clearSearchInput')}
                  removeRecentLabel={ui('removeRecentSearch')}
                  keyboardHintsLabel={ui('searchKeyboardHints')}
                  noSuggestionsLabel={ui('searchNoSuggestions')}
                  viewAllLabel={ui('searchViewAll')}
                  viewAllHref={`/${locale}/cars`}
                  makeDetailTemplate={ui('searchMakeModels')}
                  partLabel={ui('searchPart')}
                />
              </label>
              <div className="hs-row">
                <label className="hs-field">
                  <span className="sr-only">{ui('searchBody')}</span>
                  <select name="body" defaultValue="">
                    <option value="">{ui('searchBody')}</option>
                    {bodies.map((b) => (
                      <option key={b} value={b}>
                        {bodyLabel(b)}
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

            {/* The approved trust strip under the search: three honest
                promises the site actually keeps, no figures. The real
                counts live in the navy statistics band further down. */}
            <ul className="hero-trust">
              <li>
                <svg
                  className="ico"
                  viewBox="0 0 24 24"
                  width={22}
                  height={22}
                  aria-hidden="true"
                  focusable="false"
                >
                  <circle
                    cx="12"
                    cy="12"
                    r="9"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                  />
                  <path
                    d="M3 12h18M12 3c3 3.4 3 14.6 0 18M12 3c-3 3.4-3 14.6 0 18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  />
                </svg>
                <span>{v('homeTrustSpecs')}</span>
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
                    strokeWidth="1.7"
                    strokeLinejoin="round"
                  />
                  <path
                    d="m8.8 12 2.2 2.2 4.2-4.4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>{v('homeTrustSources')}</span>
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
                    d="M5 20V10M12 20V4M19 20v-7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
                <span>{v('homeTrustCompare')}</span>
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Quick access: the approved six tiles, every one a real route.
          The frame's news tile has no news route behind it, so parts
          takes its place rather than a dead link. */}
      <section className="home-sec home-quick" aria-labelledby="quick-title">
        <div className="wrap">
          <div className="home-sec-head">
            <h2 id="quick-title">{v('homeQuickTitle')}</h2>
          </div>
          <ul className="quick-tiles">
            {(
              [
                {
                  href: `/${locale}/cars`,
                  label: v('homeQuickBrand'),
                  icon: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.5 15.5 20 20M11 8v6M8 11h6',
                },
                {
                  href: `/${locale}/studio`,
                  label: v('homeQuickStudio'),
                  icon: 'M12 3 20 7.5v9L12 21l-8-4.5v-9zM12 12 20 7.5M12 12v9M12 12 4 7.5',
                },
                {
                  href: `/${locale}/cars`,
                  label: v('homeQuickFeatured'),
                  icon: 'm12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z',
                },
                {
                  href: `/${locale}/cars`,
                  label: v('homeQuickSpecs'),
                  icon: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7',
                },
                {
                  href: `/${locale}/cars/compare`,
                  label: v('homeQuickCompare'),
                  icon: 'M8 4v13M4 8l4-4 4 4M16 20V7M12 16l4 4 4-4',
                },
                {
                  href: `/${locale}/parts`,
                  label: v('homeQuickParts'),
                  icon: 'M14.7 6.3a3.6 3.6 0 0 1 4.6 4.6l-8 8-3.4.6.6-3.4 8-8Z',
                },
              ] as const
            ).map((tile) => (
              <li key={tile.label}>
                <Link href={tile.href}>
                  <svg
                    className="ico"
                    viewBox="0 0 24 24"
                    width={30}
                    height={30}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.7}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d={tile.icon} />
                  </svg>
                  <span>{tile.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {catalogueUnavailable ? (
        <section className="wrap" aria-label={states('unavailableTitle')}>
          <StateBlock
            kind="unavailable"
            title={states('unavailableTitle')}
            body={states('unavailableBody')}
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
      {brands.length > 0 ? (
        <section className="brandrow" aria-labelledby="brands-title">
          <div className="wrap">
            <div className="home-sec-head">
              <h2 id="brands-title">{ui('brandsTitle')}</h2>
              <Link className="home-sec-all" href={`/${locale}/cars`}>
                {v('homeViewAll')}
              </Link>
            </div>
            <p className="brandrow-lead">{ui('brandsLead')}</p>
            <ul>
              {brands.map((b) => {
                /* A marque with no vector mark falls back to its name set
                   as a wordmark; printing the name under it again reads
                   as a duplicate, so the visible name is dropped and the
                   link keeps it for assistive tech only. */
                const wordmark = !BRAND_MARKS[b] || BRAND_MARKS[b].kind === 'text';
                return (
                  <li key={b}>
                    <Link href={`/${locale}/cars?make=${encodeURIComponent(b.toLowerCase())}`}>
                      <BrandLogo make={b} />
                      <span className={wordmark ? 'sr-only' : 'brand-name'}>{b}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      ) : null}

      {/* Featured vehicles: the frame's band under the brands */}
      {featured.length > 0 ? (
        <FeaturedVehicles
          locale={locale}
          items={featured}
          displayed={isDisplayed(display, ASSET_CARS)}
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

      {/* Approved home order continues: body types, the 3D studio section,
          compare, parts + workshops, community, final call. Every card and
          button leads to a real route; the studio entry goes to car
          selection first, never to an empty studio. */}

      <section className="home-sec" aria-labelledby="home-studio-title">
        <div className="wrap">
          <div className="home-studio">
            <div className="home-studio-copy">
              <span className="home-studio-badge">{v('homeStudioBadge')}</span>
              <h2 id="home-studio-title">{v('homeStudioTitle')}</h2>
              <p>{v('homeStudioLead')}</p>
              <ul className="home-studio-chips">
                <li>{v('homeStudioChipRotate')}</li>
                <li>{v('homeStudioChipSave')}</li>
                <li>{v('homeStudioChipVisual')}</li>
              </ul>
              <Link className="btn primary" href={`/${locale}/studio`}>
                {v('homeStudioCta')}
              </Link>
            </div>
            <div className="home-studio-art" aria-hidden="true">
              <svg
                className="ico home-studio-svg"
                viewBox="0 0 560 240"
                width={560}
                height={240}
                role="presentation"
                focusable="false"
              >
                <defs>
                  <linearGradient id="hs-body" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0" stopColor="#266ae9" />
                    <stop offset="0.55" stopColor="#266ae9" stopOpacity="0.25" />
                    <stop offset="1" stopColor="#266ae9" stopOpacity="0.05" />
                  </linearGradient>
                </defs>
                <path
                  d="M30 168 C70 160 110 156 150 150 L205 104 C225 88 255 80 300 80 L380 80 C420 80 450 96 478 122 L520 138 C540 146 548 156 546 168 L540 182 L470 182 A42 42 0 0 0 386 182 L190 182 A42 42 0 0 0 106 182 L38 182 C28 182 24 172 30 168 Z"
                  fill="url(#hs-body)"
                  stroke="#266ae9"
                  strokeWidth="2"
                />
                <path
                  d="M215 106 L255 88 L320 88 L320 118 L200 124 Z M335 88 L385 88 C415 88 440 102 462 120 L335 118 Z"
                  fill="#eaf1fd"
                  stroke="#266ae9"
                  strokeWidth="1.5"
                />
                {[148, 428].map((cx) => (
                  <g key={cx}>
                    <circle cx={cx} cy="182" r="34" fill="#0b1b33" />
                    <circle cx={cx} cy="182" r="17" fill="none" stroke="#ffffff" strokeWidth="3" />
                    <circle cx={cx} cy="182" r="4" fill="#ffffff" />
                  </g>
                ))}
                {Array.from({ length: 9 }, (_, i) => (
                  <line
                    key={i}
                    x1={60 + i * 55}
                    y1="70"
                    x2={60 + i * 55}
                    y2="210"
                    stroke="#266ae9"
                    strokeOpacity="0.18"
                  />
                ))}
                {Array.from({ length: 4 }, (_, i) => (
                  <line
                    key={i}
                    x1="30"
                    y1={90 + i * 36}
                    x2="546"
                    y2={90 + i * 36}
                    stroke="#266ae9"
                    strokeOpacity="0.18"
                  />
                ))}
              </svg>
            </div>
            {/* The approved bottom dock: the modification sections sit
                in one bar under the car, each opening the real studio
                chooser. The paint dots are decoration only. */}
            <nav className="home-studio-dock" aria-label={v('homeStudioDockLabel')}>
              <Link href={`/${locale}/studio`}>
                {v('homeStudioDockPaint')}
                <span className="dock-dots" aria-hidden="true">
                  <i className="is-navy" />
                  <i className="is-blue" />
                  <i className="is-white" />
                  <i className="is-red" />
                </span>
              </Link>
              <Link href={`/${locale}/studio`}>{v('homeStudioDockWheels')}</Link>
              <Link href={`/${locale}/studio`}>{v('homeStudioDockInterior')}</Link>
              <Link href={`/${locale}/studio`}>{v('homeStudioDockEnvironment')}</Link>
            </nav>
          </div>
        </div>
      </section>

      {/* Approved trio + community row: parts, dealers, workshops as
          three cards with exact empty image slots (no photograph is
          linked yet, so the slot stays an honest empty panel), then
          community beside compare. Dealers stay locked in production;
          the card leads to the dealers route, which says so. */}
      <section className="home-sec home-trio-sec" aria-labelledby="home-parts-title">
        <div className="wrap home-trio">
          <article className="home-card">
            <div className="home-card-slot" aria-hidden="true" />
            <h2 id="home-parts-title">{v('homePartsTitle')}</h2>
            <p>{v('homePartsLead')}</p>
            <Link className="btn primary" href={`/${locale}/parts`}>
              {v('homePartsCta')}
            </Link>
          </article>
          <article className="home-card">
            <div className="home-card-slot" aria-hidden="true" />
            <h2>{v('homeDealersTitle')}</h2>
            <p>{v('homeDealersLead')}</p>
            <Link className="btn ghost" href={`/${locale}/dealers`}>
              {v('homeDealersCta')}
            </Link>
          </article>
          {FEATURES.WORKSHOPS ? (
            <article className="home-card">
              <div className="home-card-slot" aria-hidden="true" />
              <h2>{v('homeWorkshopsTitle')}</h2>
              <p>{v('homeWorkshopsLead')}</p>
              <Link className="btn ghost" href={`/${locale}/workshops`}>
                {v('homeWorkshopsCta')}
              </Link>
            </article>
          ) : null}
        </div>
      </section>
      <section className="home-sec home-community-sec" aria-labelledby="home-community-title">
        <div className="wrap home-community-row">
          <article className="home-card home-community-card">
            <h2 id="home-community-title">{v('homeCommunityTitle')}</h2>
            <p>{v('homeCommunityLead')}</p>
            <Link className="btn ghost" href={`/${locale}/community`}>
              {v('homeCommunityCta')}
            </Link>
          </article>
          <article className="home-card">
            <h2>{v('homeCompareTitle')}</h2>
            <p>{v('homeCompareLead')}</p>
            <Link className="btn primary" href={`/${locale}/cars/compare`}>
              {v('homeCompareCta')}
            </Link>
          </article>
        </div>
      </section>
      {/* Navy statistics band: every figure is read from the API for
          this request (facets for models/brands/body types, the
          catalogue total for configurations). No facets, no figure —
          the dash stands instead of an invented or stale number. */}
      <section className="home-stats" aria-label={v('homeStatsTitle')}>
        <div className="wrap">
          <ul>
            <li>
              <b dir="ltr">{heroCars ?? '—'}</b>
              <span>{v('statModels')}</span>
            </li>
            <li>
              <b dir="ltr">{heroBrands ?? '—'}</b>
              <span>{v('statBrands')}</span>
            </li>
            <li>
              <b dir="ltr">{catalogueUnavailable ? '—' : catalogueTotal}</b>
              <span>{v('statConfigurations')}</span>
            </li>
            <li>
              <b dir="ltr">{facets ? facets.bodies.length : '—'}</b>
              <span>{v('statBodyTypes')}</span>
            </li>
          </ul>
        </div>
      </section>

      {/* Closing call, as approved: one navy banner, one real door. */}
      <section className="home-sec home-cta-sec" aria-labelledby="home-cta-title">
        <div className="wrap">
          <div className="home-cta">
            <div className="home-cta-copy">
              <h2 id="home-cta-title">{v('homeCtaTitle')}</h2>
              <p>{v('homeCtaLead')}</p>
              <Link className="btn primary" href={`/${locale}/cars`}>
                {v('homeCtaButton')}
              </Link>
            </div>
          </div>
        </div>
      </section>
      {catalogueCapped ? (
        <section className="wrap">
          <p className="sect-note" role="status">
            {ui('catalogueCapped', { shown: vehicles.length, total: catalogueTotal })}
          </p>
        </section>
      ) : null}
    </>
  );
}
