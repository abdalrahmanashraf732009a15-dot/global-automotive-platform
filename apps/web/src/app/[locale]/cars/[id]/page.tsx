import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getVehicle, listVehicles } from '@/lib/api';
import { SourceLink } from '@gap/ui';
import PageShell from '@/components/PageShell';
import TrackEvent from '@/components/TrackEvent';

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
  const title = `${v.year ?? ''} ${v.make} ${v.model}`.trim();
  const t = await getTranslations({ locale, namespace: 'car' });
  return {
    title,
    // The car's own sentence. It used to be omitted because this generateMetadata awaits the
    // API and the tag landed in the body; the list's shell now waits for its facets, so the
    // metadata resolves with the shell and the tag is measured in the head.
    description: t('metaDescription', { car: title }),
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
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Car',
    name: `${v.year ?? ''} ${v.make} ${v.model}`.trim(),
    brand: { '@type': 'Brand', name: v.make },
    model: v.model,
    ...(v.year === null ? {} : { vehicleModelDate: String(v.year) }),
  };
  return (
    <PageShell>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
      {/* Phase K: the page itself stays a server component; this reports the view. */}
      <TrackEvent name="vehicle_view" props={{ vehicle_id: v.id }} once={`v:${v.id}`} />
      <p>
        <Link href={`/${locale}/cars`}>{t('back')}</Link>
      </p>
      <h1>
        <bdi>
          {v.year ?? t('yearUnknown')} {v.make} {v.model}
        </bdi>
      </h1>
      <p>
        <bdi>{v.variant}</bdi> · <bdi>{v.market}</bdi>
      </p>
      <p>{t('noMedia')}</p>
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
      <h2>{t('sources')}</h2>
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
    </PageShell>
  );
}
