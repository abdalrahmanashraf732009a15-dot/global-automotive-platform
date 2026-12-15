import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import CarsBrowser from '@/components/CarsBrowser';
import { ApiTimeoutError, listAllVehicles } from '@/lib/api';
import { toCatalogueItem } from '@/lib/catalogue-item';
import { displayState } from '@/lib/image-display-db';
import PageShell from '@/components/PageShell';
import { StateBlock } from '@/components/StateBlock';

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
  /* The display state comes from the database, once per request: the cards ask
     it whether a picture's record allows the picture on the page (order 027). */
  const display = await displayState();
  let items: ReturnType<typeof toCatalogueItem>[] = [];
  let unavailable = false;
  /* A request that ran out of time is not the same as a catalogue with nothing
     in it, and not the same as an API that refused: the page says which one
     happened instead of one sentence for every failure. */
  let timedOut = false;
  try {
    const list = await listAllVehicles();
    items = list.items.map((v) => toCatalogueItem(v, display));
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
