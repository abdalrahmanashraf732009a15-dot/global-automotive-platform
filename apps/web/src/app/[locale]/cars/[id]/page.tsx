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
const PASS_ROWS = (catalogue as { cars: { id: string; image?: string | null }[] }).cars;
function photoFor(v: { id: string } & Parameters<typeof vehiclePhoto>[0]) {
  const row = PASS_ROWS.find((r) => r.id === v.id);
  return (row ? carPhoto(row.image) : null) ?? vehiclePhoto(v);
}

type P = { params: Promise<{ locale: string; id: string }> };

// Static generation with 60s revalidation: metadata must be in the initial
// <head> (a slow async generateMetadata gets streamed into <body>, which
// Lighthouse and crawlers do not count). CI builds the web app with the API
// already running; unknown ids still render on demand (dynamicParams default).
export const revalidate = 60;
export async function generateStaticParams() {
  const { items } = await listVehicles();
  return items.flatMap((v) => [
    { locale: 'ar', id: v.id },
    { locale: 'en', id: v.id },
  ]);
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, id } = await params;
  const v = await getVehicle(id);
  if (!v) return {};
  const title = `${v.year} ${v.make} ${v.model}`;
  return {
    title,
    // No page-level description: this generateMetadata awaits the API, so Next
    // streams it and the meta tag lands in <body>, where Lighthouse (and some
    // crawlers) do not count it. The layout's description stays in <head>.
    alternates: {
      canonical: `/${locale}/cars/${id}`,
      languages: { ar: `/ar/cars/${id}`, en: `/en/cars/${id}` },
    },
  };
}

export default async function Car({ params }: P) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const v = await getVehicle(id);
  if (!v) notFound();
  const t = await getTranslations('car');
  const ui = await getTranslations('ui');
  const val = (x: unknown) => (x === null || x === undefined ? t('unknown') : String(x));
  const e = v.engine,
    d = v.dimensions ?? {};
  const rows: [string, unknown][] = [
    [t('power'), e.powerHp],
    [t('torque'), e.torqueNm],
    [t('displacement'), e.displacementCc],
    [t('cylinders'), e.cylinders],
    [t('length'), d.lengthMm],
    [t('width'), d.widthMm],
    [t('height'), d.heightMm],
    [t('wheelbase'), d.wheelbaseMm],
  ];
  /* Similar vehicles come from the same catalogue the buyer just browsed: same body
     style, never the car being read, and never a car the API does not have. */
  let similar: Awaited<ReturnType<typeof listVehicles>>['items'] = [];
  try {
    const all = (await listVehicles()).items;
    similar = all
      .filter((x) => x.id !== v.id && x.bodyStyle && x.bodyStyle === v.bodyStyle)
      .slice(0, 3);
  } catch {
    similar = [];
  }
  const perf: [string, unknown, string][] = [
    [t('power'), e.powerHp, 'hp'],
    [t('torque'), e.torqueNm, 'Nm'],
    [t('displacement'), e.displacementCc, 'cc'],
    [t('cylinders'), e.cylinders, ''],
  ];
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: `${v.year} ${v.make} ${v.model}`,
    brand: { '@type': 'Brand', name: v.make },
    model: v.model,
    vehicleModelDate: String(v.year),
  };
  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      <p>
        <Link href={`/${locale}/cars`}>{t('back')}</Link>
      </p>
      <h1>
        <bdi>
          {v.year} {v.make} {v.model}
        </bdi>
      </h1>
      <p>
        <bdi>{v.trim}</bdi> · <bdi>{v.market}</bdi>
      </p>
      <div className="carlayout">
        <figure className="cargallery">
          <div className="cargallery-main">
            <VehiclePhoto
              photo={photoFor(v)}
              alt={`${v.year} ${v.make} ${v.model}`}
              make={v.make}
              model={v.model}
              missingLabel={t('galleryMissing')}
            />
          </div>
          {photoFor(v) ? (
            <figcaption className="cargallery-note">{t('illustrative')}</figcaption>
          ) : null}
        </figure>

        <div className="carside">
          <p className="carside-badges">
            <span dir="ltr">{v.year}</span>
            {v.bodyStyle ? <span>{v.bodyStyle}</span> : null}
          </p>
          <h1>
            <bdi>
              {v.make} {v.model}
            </bdi>
          </h1>
          <p className="carside-trim">
            <bdi>{v.trim}</bdi> · <bdi>{v.market}</bdi>
          </p>
          <p className="carside-price">
            <span>{t('priceLabel')}</span>
            <b>{ui('priceUnavailable')}</b>
          </p>
          {/* Garage and compare are deferred from Phase 1, so this page offers the
              one action that works today: take the car into the studio. A button
              that opens a deferred page is worse than no button. */}
          <div className="carside-actions">
            <Link className="btn primary" href={`/${locale}/studio`}>
              {t('customize')}
            </Link>
          </div>
        </div>
      </div>

      <ul className="perfrow">
        {perf.map(([label, x, unit]) => (
          <li key={label}>
            <b dir="ltr">{val(x)}</b>
            <span>
              {label}
              {unit ? ` (${unit})` : ''}
            </span>
          </li>
        ))}
      </ul>

      <CarTabs
        labels={{ overview: t('overview'), specs: t('specs'), sources: t('sources') }}
        overview={
          <table>
            <caption style={{ textAlign: 'start', fontWeight: 600 }}>
              {t('engine')} / {t('dimensions')}
            </caption>
            <tbody>
              {rows.map(([k, x]) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  <td>
                    <bdi>{val(x)}</bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        }
        specs={
          <table>
            <tbody>
              {rows.map(([k, x]) => (
                <tr key={k}>
                  <th scope="row">{k}</th>
                  <td>
                    <bdi>{val(x)}</bdi>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        }
        sources={
          <ul>
            {v.sources.map((s) => (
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
        }
      />

      {similar.length ? (
        <section className="sec" aria-labelledby="similar-title">
          <h2 id="similar-title">{t('similar')}</h2>
          <ul className="vehgrid">
            {similar.map((x) => (
              <li className="vehcard" key={x.id}>
                <Link className="vehcard-media" href={`/${locale}/cars/${x.id}`}>
                  <VehiclePhoto
                    photo={photoFor(x)}
                    alt={`${x.year} ${x.make} ${x.model}`}
                    make={x.make}
                    model={x.model}
                    missingLabel={ui('noImage')}
                  />
                </Link>
                <div className="vehcard-body">
                  <h3>
                    <Link href={`/${locale}/cars/${x.id}`}>
                      <bdi>
                        {x.year} {x.make} {x.model}
                      </bdi>
                    </Link>
                  </h3>
                  <p className="vehcard-price">{ui('priceUnavailable')}</p>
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
