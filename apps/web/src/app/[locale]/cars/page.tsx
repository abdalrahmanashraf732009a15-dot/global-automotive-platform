import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { CATALOGUE as catalogue } from '@/lib/catalogue';
import CarsBrowser from '@/components/CarsBrowser';
import { carPhoto } from '@/lib/car-photos';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';
/* The catalogue record as this page reads it. Only the fields the grid prints
   are named, so a rename upstream fails the build here instead of at runtime. */
type CarRow = {
  id: string;
  make: string;
  model: string;
  trim: string;
  year: number;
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
  engine: { displacement_cc?: number | null } | null;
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
  const t = await getTranslations({ locale, namespace: 'cars' });
  const home = (await import(`../../../../messages/${locale}.json`)).default as {
    home: { lead: string };
  };
  return {
    title: t('title'),
    description: home.home.lead,
    alternates: { canonical: `/${locale}/cars`, languages: { ar: '/ar/cars', en: '/en/cars' } },
  };
}

// Static page (like the car detail page): async server pages get their
// metadata streamed into <body>, which Lighthouse (and HTML-limited bots)
// never see. The ?make= filter runs client-side in CarsBrowser, which also
// makes it work on the static Netlify export where no server exists.
//
// No Suspense boundary here on purpose. useSearchParams suspends during
// prerender, so wrapping the list in a boundary shipped the fallback as the
// HTML and made React replace that whole subtree at hydration; the replacement
// was charged to the largest-contentful paint of the first card heading
// (observed 221 ms, simulated 3321 ms, docs/reports/PERFORMANCE-AUDIT.md).
// CarsBrowser reads ?make= after mount instead, so the prerendered HTML is the
// final DOM.
export default async function Cars({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('cars');
  const states = await getTranslations('states');
  /* The list is the catalogue the home band and the car pages already read, so a
     visitor sees the same 54 records everywhere. Every figure on a card is that
     record's own; a field the record does not carry prints a dash. */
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
    /* Resolved here, on the server: the resolver reads the file headers, which a
       client component cannot do. */
    photo: carPhoto(c.image),
    powerHp: c.power_hp,
    torqueNm: c.torque_nm,
    displacementCc: c.engine?.displacement_cc ?? null,
    zeroToHundred: c.acceleration_0_100_s,
    /* The market's own figure with its own currency, or the words the record
       actually carries. Never converted, never a bare number. */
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
  const makes = [...new Set(items.map((v) => v.make))].sort((a, b) => a.localeCompare(b));
  const unavailable = false;
  return (
    <PageShell>
      <nav className="crumb" aria-label={t('title')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('title')}</span>
      </nav>
      <h1>{t('title')}</h1>
      <p className="lead">{t('lead')}</p>
      {unavailable ? (
        <StateBlock
          kind="unavailable"
          title={states('unavailableTitle')}
          body={states('unavailableBody')}
          hint={states('unavailableHint')}
          actions={
            <Link className="btn primary" href={`/${locale}/cars`}>
              {states('retry')}
            </Link>
          }
        />
      ) : (
        <CarsBrowser locale={locale} items={items} makes={makes} />
      )}
    </PageShell>
  );
}
