import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getVehicle, listVehicles } from '@/lib/api';
import { SourceLink } from '@gap/ui';
import PageShell from '@/components/PageShell';
import { CarTabs } from '@/components/CarTabs';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { carPhoto } from '@/lib/car-photos';
import { vehiclePhoto } from '@/lib/vehicle-photos';
import catalogue from '../../../../data/cars-pass.json';

/* A car page can be reached from the catalogue band, whose rows carry their own
 * picture key, and from the API catalogue, whose cars carry a make/model/year.
 * Both go through one resolver: the catalogue key first, then the API entry, and
 * nothing at all when neither holds a file, which draws the placeholder tile. */
const PASS_ROWS = (catalogue as unknown as { cars: PassRow[] }).cars;

type PassRow = {
  id: string;
  make: string;
  model: string;
  year: number | null;
  trim: string | null;
  body_type: string | null;
  body: string | null;
  fuel_type: string | null;
  drivetrain: string | null;
  transmission: string | null;
  seats: number | null;
  doors: number | null;
  power_hp: number | null;
  torque_nm: number | null;
  acceleration_0_100_s: number | null;
  top_speed_kmh: number | null;
  weight_kg: number | null;
  dimensions_mm: Record<string, number | null> | null;
  price: number | null;
  price_currency: string | null;
  price_type: string | null;
  segment: string | null;
  image: string | null;
  sources: Record<string, string> | null;
};

type P = { params: Promise<{ locale: string; id: string }> };

// Static generation with 60s revalidation: metadata must be in the initial
// <head> (a slow async generateMetadata gets streamed into <body>, which
// Lighthouse and crawlers do not count). CI builds the web app with the API
// already running; unknown ids still render on demand (dynamicParams default).
export const revalidate = 60;
export async function generateStaticParams() {
  const fromCatalogue = PASS_ROWS.map((r) => r.id);
  let fromApi: string[] = [];
  try {
    fromApi = (await listVehicles()).items.map((v) => v.id);
  } catch {
    fromApi = [];
  }
  const ids = [...new Set([...fromCatalogue, ...fromApi])];
  return ids.flatMap((id) => [
    { locale: 'ar', id },
    { locale: 'en', id },
  ]);
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, id } = await params;
  const row = PASS_ROWS.find((r) => r.id === id);
  if (row) {
    return {
      title: `${row.make} ${row.model}`,
      alternates: {
        canonical: `/${locale}/cars/${id}`,
        languages: { ar: `/ar/cars/${id}`, en: `/en/cars/${id}` },
      },
    };
  }
  const v = await getVehicle(id);
  if (!v) return {};
  return {
    title: `${v.year} ${v.make} ${v.model}`,
    // No page-level description: this generateMetadata awaits the API, so Next
    // streams it and the meta tag lands in <body>, where Lighthouse (and some
    // crawlers) do not count it. The layout's description stays in <head>.
    alternates: {
      canonical: `/${locale}/cars/${id}`,
      languages: { ar: `/ar/cars/${id}`, en: `/en/cars/${id}` },
    },
  };
}

/* The page draws one shape from two sources. Explore Cars links the catalogue's
   ids, so the catalogue is what a visitor arriving from the grid gets; an id the
   API holds and the catalogue does not still answers, because the API page and its
   links predate the catalogue. */
type View = {
  id: string;
  make: string;
  model: string;
  year: number | null;
  trim: string | null;
  body: string | null;
  fuel: string | null;
  drivetrain: string | null;
  transmission: string | null;
  seats: number | null;
  doors: number | null;
  powerHp: number | null;
  torqueNm: number | null;
  zeroTo100: number | null;
  topSpeed: number | null;
  weightKg: number | null;
  dims: Record<string, number | null>;
  price: number | null;
  currency: string | null;
  priceType: string | null;
  segment: string | null;
  photo: ReturnType<typeof carPhoto>;
  alt: string;
  sources: { name: string; url: string | null; retrievedAt: string | null }[];
  bodyKey: string | null;
};

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function fromRow(row: PassRow): View {
  return {
    id: row.id,
    make: row.make,
    model: row.model,
    year: row.year,
    trim: row.trim,
    body: row.body ?? row.body_type,
    fuel: row.fuel_type,
    drivetrain: row.drivetrain,
    transmission: row.transmission,
    seats: row.seats,
    doors: row.doors,
    powerHp: row.power_hp,
    torqueNm: row.torque_nm,
    zeroTo100: row.acceleration_0_100_s,
    topSpeed: row.top_speed_kmh,
    weightKg: row.weight_kg,
    dims: row.dimensions_mm ?? {},
    price: row.price,
    currency: row.price_currency,
    priceType: row.price_type,
    segment: row.segment,
    photo: carPhoto(row.image),
    alt: `${row.make} ${row.model}`.trim(),
    /* The catalogue cites a source per field; the page lists the distinct pages
       once, in the sources tab, instead of repeating the same URL per row. */
    sources: [...new Set(Object.values(row.sources ?? {}).filter(Boolean))].map((url) => ({
      /* The catalogue cites a page per field, so the same page repeats. Listing the
         distinct pages by host keeps the list readable and the URL stays the link. */
      name: hostOf(url),
      url,
      retrievedAt: null,
    })),
    bodyKey: row.body_type,
  };
}

export default async function Car({ params }: P) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('car');
  const ui = await getTranslations('ui');

  const row = PASS_ROWS.find((r) => r.id === id);
  let view: View | null = row ? fromRow(row) : null;
  if (!view) {
    const v = await getVehicle(id);
    if (!v) notFound();
    const e = (v.engine ?? {}) as Record<string, number | string | null>;
    const num = (x: unknown) => (typeof x === 'number' ? x : null);
    view = {
      id: v.id,
      make: v.make,
      model: v.model,
      year: v.year ?? null,
      trim: v.trim,
      body: v.bodyStyle,
      fuel: null,
      drivetrain: null,
      transmission: null,
      seats: null,
      doors: null,
      powerHp: num(e.powerHp),
      torqueNm: num(e.torqueNm),
      zeroTo100: null,
      topSpeed: null,
      weightKg: null,
      dims: (v.dimensions ?? {}) as Record<string, number | null>,
      price: null,
      currency: null,
      priceType: null,
      segment: null,
      photo: vehiclePhoto(v),
      alt: `${v.year} ${v.make} ${v.model}`,
      sources: v.sources,
      bodyKey: v.bodyStyle,
    };
  }
  const car = view;

  const unknown = ui('notAvailable');
  /* A price prints with its own currency and is never converted; a record that
     carries no price says what it is rather than showing a number nobody stands
     behind. */
  const priceText =
    car.priceType === 'price_on_request'
      ? ui('priceOnRequest')
      : car.price != null && car.currency
        ? `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(car.price)} ${car.currency}`
        : ui('priceUnavailable');

  const tiles: { value: string; label: string; unit?: string }[] = [
    {
      value: car.powerHp == null ? unknown : String(car.powerHp),
      label: t('power'),
      unit: ui('unitHp'),
    },
    {
      value: car.torqueNm == null ? unknown : String(car.torqueNm),
      label: t('torque'),
      unit: 'Nm',
    },
    {
      value: car.zeroTo100 == null ? unknown : String(car.zeroTo100),
      label: ui('specZeroToHundred'),
      unit: ui('unitSeconds'),
    },
    {
      value: car.topSpeed == null ? unknown : String(car.topSpeed),
      label: t('topSpeed'),
      unit: ui('unitKm'),
    },
    {
      value: car.weightKg == null ? unknown : String(car.weightKg),
      label: t('weight'),
      unit: 'kg',
    },
  ];

  const facts: [string, string | null][] = [
    [t('make'), car.make],
    [t('model'), car.model],
    [t('year'), car.year == null ? null : String(car.year)],
    [t('trim'), car.trim],
    [t('body'), car.body],
    [t('fuel'), car.fuel],
    [t('drivetrain'), car.drivetrain],
    [t('transmission'), car.transmission],
    [t('seats'), car.seats == null ? null : String(car.seats)],
    [t('doors'), car.doors == null ? null : String(car.doors)],
  ];

  const perf: [string, string][] = [
    [t('power'), car.powerHp == null ? unknown : `${car.powerHp} ${ui('unitHp')}`],
    [t('torque'), car.torqueNm == null ? unknown : `${car.torqueNm} Nm`],
    [
      ui('specZeroToHundred'),
      car.zeroTo100 == null ? unknown : `${car.zeroTo100} ${ui('unitSeconds')}`,
    ],
    [t('topSpeed'), car.topSpeed == null ? unknown : `${car.topSpeed} ${ui('unitKm')}`],
    [t('displacement'), car.dims.displacement == null ? unknown : String(car.dims.displacement)],
    [t('engine'), car.fuel ?? unknown],
  ];

  const dims: [string, string][] = [
    [t('length'), car.dims.length == null ? unknown : `${car.dims.length} mm`],
    [t('width'), car.dims.width == null ? unknown : `${car.dims.width} mm`],
    [t('height'), car.dims.height == null ? unknown : `${car.dims.height} mm`],
    [t('wheelbase'), car.dims.wheelbase == null ? unknown : `${car.dims.wheelbase} mm`],
    [t('weight'), car.weightKg == null ? unknown : `${car.weightKg} kg`],
    [t('seats'), car.seats == null ? unknown : String(car.seats)],
  ];

  /* Similar vehicles come from the catalogue the buyer just browsed: same body
     style, never the car being read. */
  const similar = PASS_ROWS.filter(
    (r) => r.id !== car.id && (car.bodyKey ? r.body_type === car.bodyKey : true),
  ).slice(0, 3);

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: `${car.year ?? ''} ${car.make} ${car.model}`.trim(),
    brand: { '@type': 'Brand', name: car.make },
    model: car.model,
    ...(car.year ? { vehicleModelDate: String(car.year) } : {}),
  };

  const bodyPill = car.bodyKey ? (ui(`body_${car.bodyKey}` as 'body_sedan') as string) : car.body;

  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />

      <nav className="car-crumbs" aria-label={t('crumbLabel')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <Link href={`/${locale}/cars`}>{t('crumbCars')}</Link>
        <span aria-hidden="true">/</span>
        <bdi>{car.make}</bdi>
        <span aria-hidden="true">/</span>
        <bdi>
          {car.model}
          {car.year ? ` (${car.year})` : ''}
        </bdi>
      </nav>

      <div className="car-head">
        <h1>
          <bdi>
            {car.make} {car.model}
          </bdi>
          {car.year ? (
            <span className="car-year" dir="ltr">
              {car.year}
            </span>
          ) : null}
        </h1>
        {bodyPill ? <span className="car-pill">{bodyPill}</span> : null}
      </div>
      <p className="car-sub">
        {[t('by', { make: car.make }), car.body, car.fuel].filter(Boolean).join(' · ')}
      </p>

      <div className="car-body">
        <figure className="car-gallery">
          <div className="car-gallery-main">
            <VehiclePhoto
              photo={car.photo}
              alt={car.alt}
              make={car.make}
              model={car.model}
              missingLabel={t('galleryMissing')}
            />
          </div>
          {car.photo ? (
            <figcaption className="car-gallery-note">{t('illustrative')}</figcaption>
          ) : null}
        </figure>

        <aside className="car-rail" aria-label={t('railLabel')}>
          <p className="car-price" dir="ltr">
            {priceText}
          </p>
          <p className="car-price-note">{t('priceNote')}</p>

          <div className="car-actions">
            {/* Garage and compare are still deferred, so both controls are shown
                and disabled with the reason, the way page 03 and the studio do
                it: a button that leads nowhere reads as a broken product. */}
            <span className="btn primary" aria-disabled="true" title={t('garageNote')}>
              {t('addGarage')}
            </span>
            <span className="btn ghost" aria-disabled="true" title={t('compareNote')}>
              {t('compare')}
            </span>
            <Link className="btn cyan" href={`/${locale}/studio`}>
              {t('customize')}
            </Link>
          </div>

          <p className="car-rail-line">
            <Link href={`/${locale}/dealers`}>{t('dealersCta')}</Link>
          </p>
        </aside>
      </div>

      <ul className="car-tiles">
        {tiles.map((tile) => (
          <li key={tile.label}>
            <b dir="ltr">
              {tile.value}
              {tile.unit && tile.value !== unknown ? <small>{tile.unit}</small> : null}
            </b>
            <span>{tile.label}</span>
          </li>
        ))}
      </ul>

      <CarTabs
        labels={{
          overview: t('overview'),
          specs: t('performance'),
          sources: t('dimensions'),
        }}
        overview={
          <dl className="car-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value ?? unknown}</dd>
              </div>
            ))}
          </dl>
        }
        specs={
          <dl className="car-facts">
            {perf.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <bdi>{value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        }
        sources={
          <dl className="car-facts">
            {dims.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <bdi>{value}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        }
      />

      {car.sources.length ? (
        <section className="car-sources" aria-labelledby="car-sources-title">
          <h2 id="car-sources-title">{t('sources')}</h2>
          <ul>
            {car.sources.map((s) => (
              <li key={s.url ?? s.name}>
                <SourceLink
                  name={s.name}
                  url={s.url}
                  retrieved={
                    s.retrievedAt ? `${t('retrieved')} ${s.retrievedAt.slice(0, 10)}` : undefined
                  }
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {similar.length ? (
        <section className="sec" aria-labelledby="similar-title">
          <h2 id="similar-title">{t('similar')}</h2>
          <ul className="vehgrid">
            {similar.map((x) => (
              <li className="vehcard" key={x.id}>
                <Link className="vehcard-media" href={`/${locale}/cars/${x.id}`}>
                  <VehiclePhoto
                    photo={carPhoto(x.image)}
                    alt={`${x.make} ${x.model}`}
                    make={x.make}
                    model={x.model}
                    missingLabel={ui('noImage')}
                  />
                </Link>
                <div className="vehcard-body">
                  <h3>
                    <Link href={`/${locale}/cars/${x.id}`}>
                      <bdi>
                        {x.make} {x.model}
                      </bdi>
                    </Link>
                  </h3>
                  <p className="vehcard-price">
                    {x.price != null && x.price_currency
                      ? `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(x.price)} ${x.price_currency}`
                      : ui('priceUnavailable')}
                  </p>
                  <Link className="btn ghost vehcard-cta" href={`/${locale}/cars/${x.id}`}>
                    {ui('viewDetails')}
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </PageShell>
  );
}
