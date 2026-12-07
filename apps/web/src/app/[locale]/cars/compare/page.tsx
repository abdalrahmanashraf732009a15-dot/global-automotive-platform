import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getVehicle, listVehicles, type VehicleDetail } from '@/lib/api';
import PageShell from '@/components/PageShell';
import { CompareTabs, type CompareTab } from '@/components/werks/CompareTabs';
import { photoManifest } from '@/lib/car-photos';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'compare' });
  return {
    title: t('title'),
    alternates: {
      canonical: `/${locale}/cars/compare`,
      languages: { ar: '/ar/cars/compare', en: '/en/cars/compare' },
    },
  };
}

/* The car against car page from the owner's reference (2026-12-07).
 *
 * The site already had one comparison, the studio's build against build, and it
 * stays where it is at /studio/compare. This is the comparison the reference
 * draws: two cars, their own photographs, and their real specification rows.
 * Both cars come from the catalogue, and the pair is chosen with ?a= and ?b=,
 * so the page is a link anyone can send.
 *
 * The reference shows power and torque figures; where a record does not carry
 * them the row says so rather than borrowing a number from somewhere else. */
const LOGOS: Record<string, string> = {
  ford: '/images/catalog/logo-ford.png',
  mazda: '/images/catalog/logo-mazda.png',
  honda: '/images/catalog/logo-honda.png',
};

function ownerPhoto(make: string, model: string): string | undefined {
  const k = `${make} ${model}`.toLowerCase();
  if (k.includes('mustang')) return '/images/catalog/mustang.jpg';
  if (k.includes('mx-5') || k.includes('mx5') || k.includes('miata'))
    return '/images/catalog/mx5.jpg';
  if (k.includes('civic')) return '/images/catalog/civic.jpg';
  return undefined;
}

export default async function Compare({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ a?: string; b?: string }>;
}) {
  const { locale } = await params;
  const { a, b } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('compare');
  const tc = await getTranslations('car');

  const { items } = await listVehicles();
  const photos = photoManifest();
  const photoOf = (v: { id: string; make: string; model: string }) =>
    ownerPhoto(v.make, v.model) ?? photos[v.id];

  // Default pair: the first two cars that actually have a photograph, so the
  // page opens on something to look at; otherwise the first two cars.
  const withPhoto = items.filter((v) => photoOf(v));
  const pickA = a ?? (withPhoto[0] ?? items[0])?.id;
  const pickB = b ?? (withPhoto[1] ?? items[1])?.id;

  const [carA, carB] = await Promise.all([
    pickA ? getVehicle(pickA) : Promise.resolve(null),
    pickB ? getVehicle(pickB) : Promise.resolve(null),
  ]);

  const val = (x: unknown, fallback: string): string => {
    if (x === null || x === undefined) return fallback;
    if (typeof x === 'object') {
      const o = x as Record<string, unknown>;
      const named = o.name ?? o.code;
      return typeof named === 'string' ? named : fallback;
    }
    return String(x);
  };

  const row = (label: string, key: string, from: 'engine' | 'dimensions') => ({
    label,
    a: val((carA?.[from] as Record<string, unknown> | null)?.[key], t('none')),
    b: val((carB?.[from] as Record<string, unknown> | null)?.[key], t('none')),
  });

  const tabs: CompareTab[] = [
    {
      id: 'basics',
      label: tc('tabBasics'),
      rows: [
        row(tc('power'), 'powerHp', 'engine'),
        row(tc('torque'), 'torqueNm', 'engine'),
        row(tc('displacement'), 'displacementCc', 'engine'),
        row(tc('cylinders'), 'cylinders', 'engine'),
        row(tc('transmission'), 'transmission', 'engine'),
        row(tc('drive'), 'drive', 'engine'),
      ],
    },
    {
      id: 'dims',
      label: tc('tabDims'),
      rows: [
        row(tc('length'), 'lengthMm', 'dimensions'),
        row(tc('width'), 'widthMm', 'dimensions'),
        row(tc('height'), 'heightMm', 'dimensions'),
        row(tc('wheelbase'), 'wheelbaseMm', 'dimensions'),
      ],
    },
    {
      id: 'engine',
      label: tc('tabEngine'),
      rows: [row(tc('displacement'), 'displacementCc', 'engine')],
    },
    { id: 'features', label: tc('tabFeatures'), rows: [], empty: t('noFeatures') },
  ];

  const panel = (car: VehicleDetail | null, side: 'a' | 'b') => {
    if (!car) return <div className="cmp-panel cmp-empty">{t('noCar')}</div>;
    const photo = photoOf(car);
    const logo = LOGOS[car.make.toLowerCase()];
    return (
      <div className="cmp-panel">
        <div className="cmp-shot">
          {photo ? (
            <img src={photo} alt={`${car.make} ${car.model} ${car.year}`} />
          ) : (
            <span className="cmp-noshot">{t('noPhoto')}</span>
          )}
        </div>
        <div className="cmp-meta">
          <p className="cmp-name">
            <bdi>
              {car.year} {car.make} {car.model}
            </bdi>
          </p>
          {logo ? <img className="cmp-logo" src={logo} alt={car.make} /> : null}
          <div className="cmp-switch">
            {items
              .filter((v) => v.id !== car.id)
              .slice(0, 4)
              .map((v) => (
                <Link
                  key={v.id}
                  className="cmp-chip"
                  href={`/${locale}/cars/compare?${side === 'a' ? `a=${v.id}&b=${carB?.id ?? ''}` : `a=${carA?.id ?? ''}&b=${v.id}`}`}
                >
                  <bdi>
                    {v.make} {v.model}
                  </bdi>
                </Link>
              ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <PageShell>
      <section className="cmp-hero">
        <div>
          <p className="crumb">
            <Link href={`/${locale}`}>{t('home')}</Link> /{' '}
            <Link href={`/${locale}/cars`}>{t('catalogue')}</Link>
          </p>
          <h1>{t('title')}</h1>
          <p className="car-sub">{t('lede')}</p>
        </div>
      </section>

      <div className="cmp-pair">
        {panel(carA, 'a')}
        <span className="cmp-vs" aria-hidden="true">
          VS
        </span>
        {panel(carB, 'b')}
      </div>

      <CompareTabs tabs={tabs} />
    </PageShell>
  );
}
