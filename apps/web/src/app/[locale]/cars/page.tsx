import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getVehicle, listVehicles } from '@/lib/api';
import CarsBrowser from '@/components/CarsBrowser';
import PageShell from '@/components/PageShell';
import { completenessByModel } from '@/lib/completeness';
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
  /* A failing catalogue API must not become an exception that unmounts the
     route. It becomes the data-unavailable state: no numbers are shown, the
     reader is told why, and there is a way to retry. */
  let items: Awaited<ReturnType<typeof listVehicles>>['items'] = [];
  let unavailable = false;
  try {
    items = (await listVehicles()).items;
  } catch {
    unavailable = true;
  }
  /* The card in the design prints power, torque and displacement. Those live on the car's
     own record, so they are read here rather than guessed: a car whose record lacks one
     shows a dash. */
  const details = await Promise.all(items.map((v) => getVehicle(v.id).catch(() => null)));
  const catalogue = items.map((v, i) => ({
    ...v,
    powerHp: (details[i]?.engine?.powerHp as number | undefined) ?? null,
    torqueNm: (details[i]?.engine?.torqueNm as number | undefined) ?? null,
    displacementCc: (details[i]?.engine?.displacementCc as number | undefined) ?? null,
  }));
  const completeness = completenessByModel();
  const makes = [...new Set(items.map((v) => v.make))];
  return (
    <PageShell>
      <h1>{t('title')}</h1>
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
        <CarsBrowser locale={locale} items={catalogue} makes={makes} completeness={completeness} />
      )}
    </PageShell>
  );
}
