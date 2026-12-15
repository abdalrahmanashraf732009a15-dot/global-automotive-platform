import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import CarsBrowser from '@/components/CarsBrowser';
import { ApiTimeoutError, listAllVehicles, type VehicleSummary } from '@/lib/api';
import { carPhoto } from '@/lib/car-photos';
import type { DisplayState } from '@/lib/image-display';
import { displayState } from '@/lib/image-display-db';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';
/* One card, built from one row of GET /vehicles. The page reads the API, not the
   data file: the file is the importer's input, and the database is what the site
   serves. A field the row does not carry stays null and the card prints a dash. */
function toItem(v: VehicleSummary, display: DisplayState) {
  return {
    id: v.id,
    make: v.make,
    model: v.model,
    trim: v.trim,
    year: v.year,
    bodyStyle: v.bodyStyle,
    market: v.market,
    segment: null as string | null,
    fuelType: v.fuelType ?? null,
    transmission: v.transmissionType ?? null,
    priceValue: v.priceAmount ?? null,
    image: v.imageKey ?? null,
    /* Resolved here, on the server: the resolver reads the file headers, which a
       client component cannot do. */
    photo: carPhoto(v.imageKey ?? null, display),
    illustrative: v.imageIllustrative === true,
    powerHp: v.powerHp ?? null,
    torqueNm: v.torqueNm ?? null,
    displacementCc: v.displacementCc ?? null,
    zeroToHundred: v.acceleration0To100 ?? null,
    /* The market's own figure with its own currency, or the words the record
       actually carries. Never converted, never a bare number. */
    price:
      v.priceType === 'price_on_request'
        ? { text: 'price_on_request', muted: true }
        : (v.priceType === 'starting_price' || v.priceType === 'list_price') &&
            v.priceAmount != null &&
            v.priceCurrency
          ? {
              text: `${new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(v.priceAmount)} ${v.priceCurrency}`,
              muted: false,
            }
          : null,
  };
}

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
  /* The API is the source of truth. When it cannot answer, the page says so; it
     does not fall back to the shipped data file, because a page that quietly
     reads a file while claiming to read the catalogue would hide an outage. */
  let items: ReturnType<typeof toItem>[] = [];
  let unavailable = false;
  /* A request that ran out of time is not the same as a catalogue with nothing
     in it, and not the same as an API that refused: the page says which one
     happened instead of one sentence for every failure. */
  const display = await displayState();
  let timedOut = false;
  try {
    const list = await listAllVehicles();
    items = list.items.map((v) => toItem(v, display));
  } catch (error) {
    unavailable = true;
    timedOut = error instanceof ApiTimeoutError;
  }
  const makes = [...new Set(items.map((v) => v.make))].sort((a, b) => a.localeCompare(b));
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
          title={timedOut ? states('timeoutTitle') : states('unavailableTitle')}
          body={timedOut ? states('timeoutBody') : states('unavailableBody')}
          hint={states('unavailableHint')}
          actions={
            <Link className="btn primary" href={`/${locale}/cars`}>
              {states('retry')}
            </Link>
          }
        />
      ) : (
        <CarsBrowser locale={locale} items={items} makes={makes} display={display} />
      )}
    </PageShell>
  );
}
