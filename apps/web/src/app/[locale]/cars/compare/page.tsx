import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { CATALOGUE as catalogue } from '@/lib/catalogue';
import { CompareBoard } from '@/components/CompareBoard';
import { carPhoto } from '@/lib/car-photos';
import { displayState } from '@/lib/image-display-db';
import PageShell from '@/components/PageShell';

/* The same catalogue record the grid and the car pages read, so a car carries the
   same figures and the same price here as it does on Explore Cars. */
type CarRow = {
  id: string;
  make: string;
  model: string;
  /* The catalogue's own rows: 28 of them state no model year and 7 name no trim
     (migration 0007), so both fields are read as possibly absent and printed as
     the site's dash rather than as a made-up value. */
  trim: string | null;
  year: number | null;
  body_type: string | null;
  segment: string | null;
  market: string;
  fuel_type: string | null;
  transmission: string | null;
  image: string | null;
  power_hp: number | null;
  torque_nm: number | null;
  acceleration_0_100_s: number | null;
  price: number | null;
  price_currency: string | null;
  price_type: string | null;
  engine: { displacement_cc?: number | null; cylinders?: number | null } | null;
  dimensions_mm: {
    length?: number | null;
    width?: number | null;
    height?: number | null;
    wheelbase?: number | null;
  } | null;
};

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
  /* Deferred from Phase 1: the page stays as a reference and is reachable by
     URL, but it is not indexed and nothing links to it. */
  return {
    title: t('title'),
    alternates: { canonical: `/${locale}/cars/compare` },
    robots: { index: false, follow: false },
  };
}

export default async function Compare({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('compare');
  const t2 = await getTranslations('car');
  const ui = await getTranslations('ui');

  const display = await displayState();
  const rows = (catalogue as unknown as { cars: CarRow[] }).cars;
  const items = rows.map((c) => ({
    id: c.id,
    make: c.make,
    model: c.model,
    trim: c.trim,
    year: c.year,
    bodyStyle: c.body_type,
    market: c.market,
    segment: c.segment,
    fuelType: c.fuel_type,
    transmission: c.transmission,
    priceValue: c.price,
    image: c.image,
    photo: carPhoto(c.image, display),
    powerHp: c.power_hp,
    torqueNm: c.torque_nm,
    displacementCc: c.engine?.displacement_cc ?? null,
    cylinders: c.engine?.cylinders ?? null,
    lengthMm: c.dimensions_mm?.length ?? null,
    widthMm: c.dimensions_mm?.width ?? null,
    heightMm: c.dimensions_mm?.height ?? null,
    wheelbaseMm: c.dimensions_mm?.wheelbase ?? null,
    zeroToHundred: c.acceleration_0_100_s,
    price:
      c.price_type === 'price_on_request'
        ? { text: 'price_on_request', muted: true }
        : (c.price_type === 'starting_price' || c.price_type === 'list_price') &&
            c.price != null &&
            c.price_currency
          ? {
              text: `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(c.price)} ${c.price_currency}`,
              muted: false,
            }
          : null,
  }));

  return (
    <PageShell>
      <nav className="crumb" aria-label={t('title')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('title')}</span>
      </nav>
      <h1>{t('title')}</h1>
      <p className="page-lede">{t('lede')}</p>
      <CompareBoard
        locale={locale}
        items={items}
        display={display}
        labels={{
          selected: t.raw('selectedTemplate') as string,
          highlight: t('highlight'),
          clear: t('clear'),
          empty: t('empty'),
          add: t('addVehicle'),
          addHint: t('addHint'),
          remove: t('remove'),
          upTo: t('upTo'),
          share: t('share'),
          print: t('print'),
          copied: t('copied'),
          best: t('best'),
          price: t('price'),
          priceUnavailable: ui('priceUnavailable'),
          garage: t2('addGarage'),
          financed: t('financed'),
          actionNote: t('actionNote'),
          highlightHint: t('highlightHint'),
          byMaker: t.raw('byMaker') as string,
          priceOnRequest: ui('priceOnRequest'),
          actions: t('actions'),
          sections: {
            identity: t('identity'),
            engine: t('performanceEngine'),
            dimensions: t('dimensionsWeight'),
          },
          view: ui('viewDetails'),
          unavailable: ui('valueUnavailable'),
          fields: [
            { label: t2('power'), key: 'powerHp' },
            { label: t2('torque'), key: 'torqueNm' },
            { label: t2('displacement'), key: 'displacementCc' },
            { label: t2('cylinders'), key: 'cylinders' },
            { label: t2('length'), key: 'lengthMm' },
            { label: t2('width'), key: 'widthMm' },
            { label: t2('height'), key: 'heightMm' },
            { label: t2('wheelbase'), key: 'wheelbaseMm' },
            { label: t2('year'), key: 'year' },
            { label: t2('trim'), key: 'trim' },
            { label: t2('body'), key: 'bodyStyle' },
          ],
        }}
      />
    </PageShell>
  );
}
