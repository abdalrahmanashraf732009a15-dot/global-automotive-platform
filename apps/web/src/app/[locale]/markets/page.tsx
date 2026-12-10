import type { Metadata } from 'next';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import PageShell from '@/components/PageShell';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { Latin } from '@/components/werks/Mixed';
import catalogue from '../../../data/cars-pass.json';
import { carPhoto } from '@/lib/car-photos';

/* The same 54-record catalogue the grid, the compare board and the car pages read,
   so a market here holds the same cars a visitor sees on Explore Cars. */
type CarRow = {
  id: string;
  make: string;
  model: string;
  year: number | null;
  market: string;
  image: string | null;
  price: number | null;
  price_currency: string | null;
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
  searchParams: Promise<{ region?: string }>;
}) {
  const { locale } = await params;
  const { region } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('pages.markets');

  const rows = (catalogue as unknown as { cars: CarRow[] }).cars;
  const cars = rows.map((c) => ({
    id: c.id,
    make: c.make,
    model: c.model,
    year: c.year,
    market: c.market,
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

  const markets = [...new Set(cars.map((v) => v.market))];
  /* Open on the market that actually carries priced records: the catalogue's first
     market in file order is the one with none, and a market page that opens on four
     "price unavailable" cards shows a visitor nothing. */
  const priced = (m: string) =>
    cars.filter((v) => v.market === m && v.priceText !== t('priceUnavailable')).length;
  const lead = [...markets].sort((a, b) => priced(b) - priced(a))[0];
  const active = region && markets.includes(region) ? region : lead;
  const inMarket = active ? cars.filter((v) => v.market === active) : [];
  const makes = [...new Set(inMarket.map((v) => v.make))];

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
          <form className="secbar" method="get">
            <label className="secbar-field">
              <span>{t('regionLabel')}</span>
              <select name="region" defaultValue={active}>
                {markets.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <span className="secbar-count">
              {t('count')} <b dir="ltr">{markets.length}</b>
            </span>
            <button className="btn primary" type="submit">
              {t('apply')}
            </button>
          </form>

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
              {[...inMarket]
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
                      <em dir="ltr">{v.priceText}</em>
                    </span>
                  </Link>
                </li>
                ))}
            </ul>
          </section>
        </>
      ) : (
        <p className="note">{t('emptyBody')}</p>
      )}
    </PageShell>
  );
}
