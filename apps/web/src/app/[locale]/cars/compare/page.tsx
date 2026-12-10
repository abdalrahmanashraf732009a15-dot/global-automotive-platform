import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getVehicle, listVehicles } from '@/lib/api';
import { CompareBoard } from '@/components/CompareBoard';
import PageShell from '@/components/PageShell';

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

  let items: Awaited<ReturnType<typeof listVehicles>>['items'] = [];
  try {
    items = (await listVehicles()).items;
  } catch {
    items = [];
  }
  const details = await Promise.all(items.map((v) => getVehicle(v.id).catch(() => null)));
  const rows = items.map((v, i) => {
    const d = details[i];
    return {
      ...v,
      powerHp: (d?.engine?.powerHp as number | undefined) ?? null,
      cylinders: (d?.engine?.cylinders as number | undefined) ?? null,
      torqueNm: (d?.engine?.torqueNm as number | undefined) ?? null,
      displacementCc: (d?.engine?.displacementCc as number | undefined) ?? null,
      lengthMm: (d?.dimensions?.lengthMm as number | undefined) ?? null,
      widthMm: (d?.dimensions?.widthMm as number | undefined) ?? null,
      heightMm: (d?.dimensions?.heightMm as number | undefined) ?? null,
      wheelbaseMm: (d?.dimensions?.wheelbaseMm as number | undefined) ?? null,
    };
  });

  return (
    <PageShell>
      <h1>{t('title')}</h1>
      <p className="page-lede">{t('lede')}</p>
      <CompareBoard
        locale={locale}
        items={rows}
        labels={{
          selected: t('selectedTemplate'),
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
          byMaker: t('byMaker'),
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
