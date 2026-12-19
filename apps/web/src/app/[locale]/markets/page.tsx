import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { Latin } from '@/components/werks/Mixed';
import { CATALOGUE as catalogue } from '@/lib/catalogue';
import { carPhoto } from '@/lib/car-photos';

/* The same 54-record catalogue the grid, the compare board and the car pages read,
   so a market here holds the same cars a visitor sees on Explore Cars. */
type CarRow = {
  id: string;
  make: string;
  model: string;
  year: number | null;
  market: string;
  segment: string | null;
  price_currency: string | null;
  power_hp: number | null;
  image: string | null;
  price: number | null;
  price_type: string | null;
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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'pages.markets' });
  return { title: t('title'), description: t('lead') };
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
    currency?: string;
    category?: string;
    q?: string;
  }>;
}) {
  const { locale } = await params;
  const { region, zone, currency, category, q } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('pages.markets');

  const rows = (catalogue as unknown as { cars: CarRow[] }).cars;
  const cars = rows.map((c) => ({
    id: c.id,
    make: c.make,
    model: c.model,
    year: c.year,
    market: c.market,
    segment: c.segment,
    currency: c.price_currency,
    powerHp: c.power_hp,
    image: c.image,
    photo: carPhoto(c.image),
    /* The market's own figure with its own currency, or the words the record
       carries. Never converted, never a bare number. */
    priceText:
      c.price_type === 'price_on_request'
        ? t('priceOnRequest')
        : (c.price_type === 'starting_price' || c.price_type === 'list_price') &&
            c.price != null &&
            c.price_currency
          ? `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(c.price)} ${c.price_currency}`
          : t('priceUnavailable'),
  }));

  /* A record that states no market is not a market: the batch rows added on 19 Dec carry
     `market: null`, and an empty entry here became a link whose text was empty and whose
     href read `?region=null` - the link-name violation axe reported. Filtering the empty
     value keeps the page to markets that actually exist in the file. */
  const markets = [...new Set(cars.map((v) => v.market))].filter(
    (m): m is string => typeof m === 'string' && m.length > 0,
  );
  /* Open on the market that actually carries priced records: the catalogue's first
     market in file order is the one with none, and a market page that opens on four
     "price unavailable" cards shows a visitor nothing. */
  const priced = (m: string) =>
    cars.filter((v) => v.market === m && v.priceText !== t('priceUnavailable')).length;
  const lead = [...markets].sort((a, b) => priced(b) - priced(a))[0];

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
  /* `lead` is undefined when no market carries a priced record; the tab link then points
     at the unfiltered page instead of `?region=undefined`. */
  const allZonesHref = active
    ? `/${locale}/markets?region=${encodeURIComponent(active)}`
    : `/${locale}/markets`;
  const inMarket = active ? cars.filter((v) => v.market === active) : [];
  const makes = [...new Set(inMarket.map((v) => v.make))];
  const currencies = [...new Set(cars.map((v) => v.currency).filter(Boolean) as string[])];
  const categories = [...new Set(cars.map((v) => v.segment).filter(Boolean) as string[])];
  const matches = (v: (typeof cars)[number]) =>
    (!currency || v.currency === currency) &&
    (!category || v.segment === category) &&
    (!q || `${v.make} ${v.model}`.toLowerCase().includes(q.toLowerCase()));
  const featured = [...inMarket].filter(matches);

  return (
    <PageShell>
      <nav className="crumbs" aria-label={t('crumb')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('crumb')}</span>
      </nav>

      <h1>{t('title')}</h1>
      <p className="lead">{t('lead')}</p>
      {/* The owner's decision of 2026-12-09: only the markets the database holds
          are shown, labelled as what is available today, and the page says the
          coverage grows in steps. Egypt and the Gulf are not listed until their
          records exist. */}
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
              <span>{t('currencyLabel')}</span>
              <select name="currency" defaultValue={currency ?? ''}>
                <option value="">{t('allCurrencies')}</option>
                {currencies.map((c) => (
                  <option key={c} value={c}>
                    {c}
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
            <Link className={!zone ? 'on' : undefined} href={allZonesHref}>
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
                <img className="mapimg" src="/images/maps/world-ne-110m.svg" alt="" />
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
              {[...featured]
                .sort(
                  (a, b) =>
                    Number(a.priceText === t('priceUnavailable')) -
                    Number(b.priceText === t('priceUnavailable')),
                )
                .slice(0, 4)
                .map((v) => (
                  <li key={v.id}>
                    <Link className="mrow-card" href={`/${locale}/cars/${v.id}`}>
                      <VehiclePhoto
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
                        {v.powerHp != null ? <small dir="ltr">{v.powerHp} HP</small> : null}
                        <em dir="ltr">{v.priceText}</em>
                        {v.priceText !== t('priceUnavailable') ? (
                          <span className="mrow-cta">{t('localOffer')}</span>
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
