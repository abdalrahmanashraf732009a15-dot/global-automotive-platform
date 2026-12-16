import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { preload } from 'react-dom';
import { getVehicle, listVehicles } from '@/lib/api';
import { SourceLink } from '@gap/ui';
import PageShell from '@/components/PageShell';
import { CarTabs } from '@/components/CarTabs';
import { VehiclePhoto } from '@/components/VehiclePhoto';
import { carPhoto } from '@/lib/car-photos';
import { vehiclePhoto } from '@/lib/vehicle-photos';
import { ASSET_CARS, isDisplayed, type DisplayState } from '@/lib/image-display';
import { displayState } from '@/lib/image-display-db';
import { CATALOGUE as catalogue } from '@/lib/catalogue';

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

/* One 16px glyph per fact row, drawn on the same 24 grid as the studio's marks so
   the grid reads as one set. */
const FACT_ICONS: Record<string, React.ReactNode> = {
  body: <path d="M3 14h18M5 14l2-5h10l2 5M7 14v3M17 14v3" />,
  seats: <path d="M7 4v9m0 0h7a3 3 0 0 1 3 3v4M7 13H5a2 2 0 0 0-2 2v2" />,
  doors: <path d="M4 5h11l5 4v10H4zM15 5v14" />,
  fuel: <path d="M6 21V5a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v16M4 21h13M9 8h3" />,
  drive: <path d="M12 4v6m0 0-4 3m4-3 4 3M6 17h12" />,
  gearbox: <path d="M7 5v14M12 5v14M17 5v14M7 9h10M7 15h10" />,
  year: <path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" />,
  trim: <path d="M4 7h16M4 12h10M4 17h13" />,
};

function FactIcon({ name }: { name: keyof typeof FACT_ICONS | string }) {
  return (
    <svg
      className="car-fact-icon"
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {FACT_ICONS[name] ?? FACT_ICONS.trim}
    </svg>
  );
}

// Static generation with 60s revalidation: metadata must be in the initial
// <head> (a slow async generateMetadata gets streamed into <body>, which
// Lighthouse and crawlers do not count). CI builds the web app with the API
// already running; unknown ids still render on demand (dynamicParams default).
export const revalidate = 60;
export async function generateStaticParams() {
  let fromApi: string[] = [];
  try {
    fromApi = (await listVehicles()).items.map((v) => v.id);
  } catch {
    fromApi = [];
  }
  const ids = [...new Set([...PASS_ROWS.map((r) => r.id), ...fromApi])];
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
    title: [v.year, v.make, v.model].filter((part) => part != null && part !== '').join(' '),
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
  /* Either a catalogue picture (the 54 files, asset `cars-pass-images`) or a
     licensed photograph of the car itself (asset `img-real-...`): the slot is the
     same, the record behind it differs. */
  photo: ReturnType<typeof carPhoto> | ReturnType<typeof vehiclePhoto>;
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

function fromRow(row: PassRow, display: DisplayState): View {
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
    photo: carPhoto(row.image, display),
    alt: `${row.make} ${row.model}`.trim(),
    /* The catalogue cites a page per field, so the same page repeats. Listing the
       distinct pages by host keeps the list readable and the URL stays the link. */
    sources: [...new Set(Object.values(row.sources ?? {}).filter(Boolean))].map((url) => ({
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

  const display = await displayState();
  const row = PASS_ROWS.find((r) => r.id === id);
  let view: View | null = row ? fromRow(row, display) : null;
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
      photo: vehiclePhoto(v, display),
      alt: [v.year, v.make, v.model].filter((part) => part != null && part !== '').join(' '),
      sources: v.sources,
      bodyKey: v.bodyStyle,
    };
  }
  const car = view;

  /* A price prints with its own currency and is never converted; a record that
     carries no price says what it is rather than showing a number nobody stands
     behind. */
  const priceText =
    car.priceType === 'price_on_request'
      ? ui('priceOnRequest')
      : car.price != null && car.currency
        ? `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(car.price)} ${car.currency}`
        : ui('priceUnavailable');

  /* A figure the record does not hold is not drawn at all: an empty tile or a
     "Not available" row reads as a broken page, and the same rule already keeps
     empty sections off the other pages. */
  const tiles = [
    car.powerHp != null && { value: String(car.powerHp), unit: ui('unitHp'), label: t('power') },
    car.torqueNm != null && { value: String(car.torqueNm), unit: 'Nm', label: t('torque') },
    car.zeroTo100 != null && {
      value: String(car.zeroTo100),
      unit: ui('unitSeconds'),
      label: ui('specZeroToHundred'),
    },
    car.topSpeed != null && {
      value: String(car.topSpeed),
      unit: ui('unitKm'),
      label: t('topSpeed'),
    },
    car.weightKg != null && { value: String(car.weightKg), unit: 'kg', label: t('weight') },
  ].filter(Boolean) as { value: string; unit: string; label: string }[];

  /* Every category the page knows about is listed, and a category the record
     does not hold says so in the manufacturer's own words — "Not published by
     the manufacturer" (car.unknown, both locales) — instead of the row
     disappearing. Dropping the row left a visitor unable to tell a car whose
     fuel type the maker never published from a page that lost the field, and
     the empty row is the reading the catalogue's own rule forbids: a missing
     value is stated, never filled in and never hidden. */
  const stated = (value: string | null | undefined) =>
    value == null || value === '' ? t('unknown') : value;
  /* The year and the trim are two facts the page asks for, and a record that
     states neither still answers: the row prints the site's dash in both
     languages. Inventing a year is the one thing the catalogue forbids. */
  const facts = [
    ['body', t('body'), stated(car.body)],
    ['seats', t('seats'), car.seats == null ? t('unknown') : String(car.seats)],
    ['doors', t('doors'), car.doors == null ? t('unknown') : String(car.doors)],
    ['fuel', t('fuel'), stated(car.fuel)],
    ['drive', t('drivetrain'), stated(car.drivetrain)],
    ['gearbox', t('transmission'), stated(car.transmission)],
    ['year', t('year'), car.year == null ? '—' : String(car.year)],
    ['trim', t('trim'), car.trim ?? '—'],
  ] as [string, string, string][];

  const perf = (
    [
      [t('power'), car.powerHp == null ? null : `${car.powerHp} ${ui('unitHp')}`],
      [t('torque'), car.torqueNm == null ? null : `${car.torqueNm} Nm`],
      [
        ui('specZeroToHundred'),
        car.zeroTo100 == null ? null : `${car.zeroTo100} ${ui('unitSeconds')}`,
      ],
      [t('topSpeed'), car.topSpeed == null ? null : `${car.topSpeed} ${ui('unitKm')}`],
      [t('fuel'), car.fuel],
      [t('drivetrain'), car.drivetrain],
      [t('transmission'), car.transmission],
    ] as [string, string | null][]
  ).filter(([, value]) => value) as [string, string][];

  const dims = (
    [
      [t('length'), car.dims.length == null ? null : `${car.dims.length} mm`],
      [t('width'), car.dims.width == null ? null : `${car.dims.width} mm`],
      [t('height'), car.dims.height == null ? null : `${car.dims.height} mm`],
      [t('wheelbase'), car.dims.wheelbase == null ? null : `${car.dims.wheelbase} mm`],
      [t('weight'), car.weightKg == null ? null : `${car.weightKg} kg`],
      [t('seats'), car.seats == null ? null : String(car.seats)],
    ] as [string, string | null][]
  ).filter(([, value]) => value) as [string, string][];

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

  const factGrid = (rows: [string, string][], withIcons: boolean) => (
    <dl className={`car-facts${withIcons ? ' car-facts-icons' : ''}`}>
      {rows.map(([label, value]) => (
        <div key={label}>
          {withIcons ? <FactIcon name={label} /> : null}
          <dt>{label}</dt>
          <dd>
            <bdi>{value}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );

  // This page is the one the layout shift was measured on: its heading and body
  // copy are the largest text on it, so both faces have to be in hand before the
  // first layout or the swap moves the whole body down. The preload lives here
  // and not in the locale layout because a preload on every page made WebKit
  // stop firing the load event on /ar/admin/moderation.
  preload('/fonts/BarlowCondensed-700.woff2', {
    as: 'font',
    type: 'font/woff2',
    crossOrigin: 'anonymous',
  });
  if (locale === 'ar') {
    preload('/fonts/NotoKufiArabic.woff2', {
      as: 'font',
      type: 'font/woff2',
      crossOrigin: 'anonymous',
    });
  }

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
              assetId={car.photo?.assetId}
              displayed={car.photo ? isDisplayed(display, car.photo.assetId) : false}
              photo={car.photo}
              alt={car.alt}
              make={car.make}
              model={car.model}
              missingLabel={t('galleryMissing')}
              priority
              /* The figure is not inside a link, so a CC-BY credit can link to the
                 file's own page, which is what the licence asks for. */
              creditLink
              /* The banner is 1fr of the page container beside a 401 px rail: about
                 880 px at the widest layout, the full width on a phone. Stated so the
                 browser picks the 840 or the 1680 file for the box it is drawn in. */
              sizes="(min-width: 1200px) 880px, 100vw"
            />
          </div>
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

      {tiles.length ? (
        <ul className="car-tiles" data-count={tiles.length}>
          {tiles.map((tile) => (
            <li key={tile.label}>
              <b dir="ltr">
                {tile.value}
                <small>{tile.unit}</small>
              </b>
              <span>{tile.label}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <CarTabs
        labels={{
          overview: t('overview'),
          specs: t('performance'),
          sources: t('dimensions'),
        }}
        overview={
          <>
            {facts.length
              ? factGrid(
                  facts.map(([, l, v]) => [l, v as string]),
                  true,
                )
              : null}
          </>
        }
        specs={perf.length ? factGrid(perf, false) : <p className="car-none">{t('noFacts')}</p>}
        sources={dims.length ? factGrid(dims, false) : <p className="car-none">{t('noFacts')}</p>}
      />

      {similar.length ? (
        <section className="car-similar" aria-labelledby="similar-title">
          <h2 id="similar-title">{t('similar')}</h2>
          <ul className="car-sim">
            {similar.map((x) => (
              <li key={x.id}>
                <Link className="car-sim-row" href={`/${locale}/cars/${x.id}`}>
                  <span className="car-sim-thumb">
                    <VehiclePhoto
                      assetId={ASSET_CARS}
                      displayed={isDisplayed(display, ASSET_CARS)}
                      photo={carPhoto(x.image, display)}
                      alt={`${x.make} ${x.model}`}
                      make={x.make}
                      model={x.model}
                      missingLabel={ui('noImage')}
                    />
                  </span>
                  <span className="car-sim-body">
                    <b>
                      <bdi>
                        {x.make} {x.model}
                      </bdi>
                    </b>
                    <span className="car-sim-meta">
                      {[
                        x.price != null && x.price_currency
                          ? `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(x.price)} ${x.price_currency}`
                          : ui('priceUnavailable'),
                        x.power_hp != null ? `${x.power_hp} ${ui('unitHp')}` : null,
                        x.body_type ? (ui(`body_${x.body_type}` as 'body_sedan') as string) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {/* Provenance lives at the foot of the page, not in the body: the reference
          has no sources section, but every figure here has to be checkable. */}
      {car.sources.length ? (
        <details className="car-provenance">
          <summary>{t('dataSources')}</summary>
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
        </details>
      ) : null}
    </PageShell>
  );
}
