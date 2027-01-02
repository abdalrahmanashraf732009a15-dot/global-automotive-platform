import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { Latin } from '@/components/werks/Mixed';
import { filterVehicles, getAllVehiclesResult } from '@/lib/catalog';
import { carPhoto } from '@/lib/car-photos';
import { FEATURES } from '@/lib/features';
import { MARKET } from '@/lib/market';
import { ASSET_CARS, isDisplayed } from '@/lib/image-display';
import { displayState } from '@/lib/image-display-db';
import { LockedSurface, PageHero } from '@/components/ApprovedVisual';
import { demoPreviewEnabled } from '@/lib/demo-preview';

/* The rows this page prints, built from the API's own records: the same cars the
   grid and the car pages read, so a market here holds the same cars a visitor sees
   on Explore Cars. */
type CarRow = {
  id: string;
  make: string;
  model: string;
  year: number | null;
  market: string;
  /* The record's own classification, read from the API since order 062: the
     category control had nothing to offer while this was hardcoded null. */
  segment: string | null;
  powerHp: number | null;
  image: string | null;
  photo: ReturnType<typeof carPhoto>;
};

/* Equirectangular percentages for the markets in the catalogue: longitude maps to
   left, latitude to top, over a full -180..180 / -90..90 extent. */
const PINS: Record<string, [number, number]> = {
  DE: [52.89, 21.56],
  EG: [58.56, 35.12],
  AU: [87.17, 64.06],
  CA: [20.47, 18.84],
  SA: [62.53, 36.72],
};

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

/* The markets are counted from the catalogue, which is the API's, so the page is
   rendered per request: a build with no API must not bake a page of zeros, and a
   request with no API fails to the error boundary rather than reading a file. */
export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.markets' });
  return {
    title: t('title'),
    description: t('lead'),
    robots: FEATURES.MARKETS ? undefined : { index: false, follow: true },
  };
}

/**
 * Markets (design page 4).
 *
 * The design's frame — breadcrumb, title, a filter row, a dark panel with the
 * markets on it, a selected-market card, a brand strip and a vehicle row — built
 * from the markets the catalogue actually documents. Every figure is counted
 * from those records; a figure the data does not hold says so instead of showing
 * a number.
 *
 * The reference's map is not used: it is an illustration whose pins sit on
 * markets that do not exist here, and the project holds no licensed map asset.
 * The panel lists the documented markets instead, and the page says so.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    region?: string;
    zone?: string;
    category?: string;
    q?: string;
  }>;
}) {
  const { locale } = await params;
  /* Locked by decision, not a generic 404, and before any catalogue read:
     the approved frame disabled, with no market data at all. */
  if (!FEATURES.MARKETS && !demoPreviewEnabled()) {
    setRequestLocale(locale);
    const t = await getTranslations('pages.markets');
    const v = await getTranslations('vision');
    return (
      <PageShell>
        <nav className="crumbs" aria-label={t('crumb')}>
          <Link href={`/${locale}`}>{t('crumbHome')}</Link>
          <span aria-hidden="true">/</span>
          <span>{t('crumb')}</span>
        </nav>
        <LockedSurface
          locale={locale}
          title={t('title')}
          body={v('visualMarketsLockedBody')}
          badge={v('visualLockedBadge')}
          note={v('visualLockedNote')}
          cards={[t('mapTitle'), t('selectedTitle'), t('brandsTitle')]}
          actions={
            <Link className="btn primary" href={`/${locale}/cars`}>
              {v('visualBrowseCars')}
            </Link>
          }
        />
      </PageShell>
    );
  }
  const { region, zone, category, q } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('pages.markets');
  const ui = await getTranslations('ui');

  const display = await displayState();
  /* The list walk stops at its cap: when it does, every count and row below
     is counted from the first slice, and the page says so with the real
     numbers instead of presenting the slice as the whole catalogue. */
  const catalogue = await getAllVehiclesResult();
  const vehicles = catalogue.items;
  const cars: CarRow[] = vehicles.map((c) => ({
    id: c.id,
    make: c.make,
    model: c.model,
    year: c.year,
    /* One market is published (order 060 WP55), so every row carries it. */
    market: MARKET,
    /* The model's own classification, which the category control lists (0041). */
    segment: c.segment ?? null,
    powerHp: c.powerHp ?? null,
    image: c.imageKey ?? null,
    photo: carPhoto(c.imageKey ?? null, display),
  }));

  const markets = [...new Set(cars.map((v) => v.market))];
  /* Open on the first market the records carry. The page used to open on the one
     with the most published amounts; nothing is priced any more (order 060 WP56),
     so the file's own order decides. */
  const lead = markets[0];

  /* A country's zone is geography, not a figure: it is the one mapping this page
     adds on top of the catalogue, and it exists so the reference's region tabs and
     region select have something true to act on. */
  const ZONE_OF: Record<string, string> = {
    DE: 'europe',
    EG: 'africa',
    AU: 'asiaPacific',
    CA: 'northAmerica',
    SA: 'middleEast',
  };
  const zones = [...new Set(markets.map((m) => ZONE_OF[m]).filter(Boolean))];
  const zoneMarkets = zone ? markets.filter((m) => ZONE_OF[m] === zone) : markets;
  /* A region tab narrows the countries, so it also picks the market the page
     shows: opening on a market from another region would contradict the tab. */
  const active =
    region && zoneMarkets.includes(region) ? region : zone ? (zoneMarkets[0] ?? lead) : lead;
  const inMarket = active ? cars.filter((v) => v.market === active) : [];
  const makes = [...new Set(inMarket.map((v) => v.make))];
  const categories = [...new Set(cars.map((v) => v.segment).filter(Boolean) as string[])];
  /* The country and text controls narrow the list the page already holds, through
     the catalogue client's own filter, so that rule is written once. A category is
     applied on top because the client's filter does not carry one. */
  const narrowed = new Set(filterVehicles(vehicles, { q: q || undefined }).map((v) => v.id));
  const featured = inMarket.filter(
    (v) => narrowed.has(v.id) && (!category || v.segment === category),
  );

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('crumb')}</span>
      </nav>

      <PageHero title={t('title')} lead={t('lead')} />
      {demoPreviewEnabled() && !FEATURES.MARKETS ? (
        <p className="vv-demo-banner" role="note">
          <strong>{(await getTranslations({ locale, namespace: 'vision' }))('demoBannerTitle')}</strong>
        </p>
      ) : null}
      {/* The owner's decision of 2026-12-09: only the markets the database holds
          are shown, labelled as what is available today, and the page says the
          coverage grows in steps. Egypt and the Gulf are not listed until their
          records exist. */}
      {catalogue.capped ? (
        <p className="sect-note" role="status">
          {t('catalogueCapped', { shown: vehicles.length, total: catalogue.total })}
        </p>
      ) : null}
      {markets.length > 0 ? (
        <p className="markets-scope">
          <b>{t('availableNow')}:</b> <span dir="ltr">{markets.join(' · ')}</span>
        </p>
      ) : null}

      {markets.length > 0 ? (
        <>
          <form className="secbar catfilter" method="get">
            <label className="secbar-field">
              <span>{t('countryLabel')}</span>
              <select name="region" defaultValue={active}>
                {zoneMarkets.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="secbar-field">
              <span>{t('zoneLabel')}</span>
              <select name="zone" defaultValue={zone ?? ''}>
                <option value="">{t('allZones')}</option>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {t(`zone_${z}` as 'zone_europe')}
                  </option>
                ))}
              </select>
            </label>
            <label className="secbar-field">
              <span>{t('categoryLabel')}</span>
              <select name="category" defaultValue={category ?? ''}>
                <option value="">{t('allCategories')}</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="secbar-field secbar-search">
              <span>{t('searchLabel')}</span>
              <input
                type="search"
                name="q"
                defaultValue={q ?? ''}
                placeholder={t('searchPlaceholder')}
              />
            </label>
            <button className="btn primary" type="submit">
              {t('apply')}
            </button>
          </form>
          <nav className="zonetabs" aria-label={t('zoneLabel')}>
            <Link
              className={!zone ? 'on' : undefined}
              href={`/${locale}/markets?region=${encodeURIComponent(active)}`}
            >
              {t('allZones')}
            </Link>
            {zones.map((z) => (
              <Link
                key={z}
                className={zone === z ? 'on' : undefined}
                href={`/${locale}/markets?zone=${z}`}
              >
                {t(`zone_${z}` as 'zone_europe')}
              </Link>
            ))}
          </nav>

          <p className="markets-note">{t('expansionNote')}</p>

          <div className="marketgrid">
            <section className="mappanel" aria-labelledby="markets-panel-title">
              <div className="mappanel-head">
                <h2 id="markets-panel-title">{t('mapTitle')}</h2>
                <ul>
                  {markets.map((m) => (
                    <li key={m}>
                      <Link
                        className={m === active ? 'on' : undefined}
                        href={`/${locale}/markets?region=${encodeURIComponent(m)}`}
                      >
                        {m}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
              {/* The outline is Natural Earth 110m (public domain), projected
                  equirectangular, so a pin is just its market's latitude and
                  longitude. Only the markets this catalogue documents get one. */}
              <div className="mapwrap" aria-hidden="true">
                {isDisplayed(display, 'map-world-ne-110m') ? (
                  <img className="mapimg" src="/images/maps/world-ne-110m.svg" alt="" />
                ) : null}
                {markets.map((m) => {
                  const pin = PINS[m];
                  if (!pin) return null;
                  return (
                    <span
                      key={m}
                      className={m === active ? 'mappin on' : 'mappin'}
                      style={{ left: `${pin[0]}%`, top: `${pin[1]}%` }}
                    >
                      <i />
                      <b>{m}</b>
                    </span>
                  );
                })}
              </div>
              <ul className="mappanel-list">
                {markets.map((m) => {
                  const rows = cars.filter((v) => v.market === m);
                  return (
                    <li key={m}>
                      <Link
                        className={m === active ? 'on' : undefined}
                        href={`/${locale}/markets?region=${encodeURIComponent(m)}`}
                      >
                        <b>{m}</b>
                        <span>
                          <span dir="ltr">{rows.length}</span> {t('vehicles')}
                          {' · '}
                          <span dir="ltr">{new Set(rows.map((v) => v.make)).size}</span>{' '}
                          {t('makes')}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <p className="mappanel-note">{t('mapNote')}</p>
            </section>

            <section className="mcard" aria-labelledby="market-title">
              <p className="mcard-eyebrow">{t('selectedTitle')}</p>
              <h2 id="market-title">{active}</h2>
              <dl className="mcard-figures">
                <div>
                  <dt>{t('vehicles')}</dt>
                  <dd dir="ltr">{inMarket.length}</dd>
                </div>
                <div>
                  <dt>{t('makes')}</dt>
                  <dd dir="ltr">{makes.length}</dd>
                </div>
                <div>
                  <dt>{t('dutyLabel')}</dt>
                  <dd>{t('unavailable')}</dd>
                </div>
                <div>
                  <dt>{t('deliveryLabel')}</dt>
                  <dd>{t('unavailable')}</dd>
                </div>
              </dl>
              <Link className="btn primary" href={`/${locale}/cars`}>
                {t('browse')}
              </Link>
            </section>
          </div>

          <section className="sec" aria-labelledby="market-brands-title">
            <div className="sec-head sec-head-row">
              <h2 id="market-brands-title">{t('brandsTitle')}</h2>
            </div>
            <ul className="brands">
              {makes.map((m) => (
                <li className="brand-item" key={m}>
                  <span className="bn">
                    <Latin>{m}</Latin>
                  </span>
                  <em>{t('inMarket')}</em>
                </li>
              ))}
            </ul>
          </section>

          <section className="sec" aria-labelledby="market-cars-title">
            <div className="sec-head sec-head-row">
              <h2 id="market-cars-title">{t('vehiclesTitle')}</h2>
              <Link className="pill" href={`/${locale}/cars`}>
                {t('allCars')}
              </Link>
            </div>
            <ul className="mrow">
              {[...featured].slice(0, 4).map((v) => (
                <li key={v.id}>
                  <Link className="mrow-card" href={`/${locale}/cars/${v.id}`}>
                    <VehiclePhoto
                      assetId={ASSET_CARS}
                      displayed={isDisplayed(display, ASSET_CARS)}
                      photo={v.photo}
                      alt={`${v.year ?? ''} ${v.make} ${v.model}`.trim()}
                      make={v.make}
                      model={v.model}
                      missingLabel={t('missingPhoto')}
                    />
                    <span className="mrow-body">
                      <b>
                        {v.make} {v.model}
                      </b>
                      {v.year ? <small dir="ltr">{v.year}</small> : null}
                      {v.powerHp != null ? (
                        <small dir="ltr">
                          {v.powerHp} {ui('unitHp')}
                        </small>
                      ) : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            {featured.length === 0 ? <p className="note">{t('noMatches')}</p> : null}
          </section>
        </>
      ) : (
        <p className="note">{t('emptyBody')}</p>
      )}
    </PageShell>
  );
}
