import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getAllVehicles } from '@/lib/catalog';
import { toCatalogueItem } from '@/lib/catalogue-item';
import { CompareBoard } from '@/components/CompareBoard';
import { parseCompareIds } from '@/lib/compare-selection';
import { displayState } from '@/lib/image-display-db';
import { ASSET_VEHICLE_RENDERS, isDisplayed } from '@/lib/image-display';
import { vehiclePhoto } from '@/lib/vehicle-photos';
import PageShell from '@/components/PageShell';

export function generateStaticParams() {
  return [{ locale: 'ar' }, { locale: 'en' }];
}
export const dynamic = 'force-dynamic';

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

export default async function Compare({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ ids?: string | string[] }>;
}) {
  const { locale } = await params;
  const { ids } = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('compare');
  const t2 = await getTranslations('car');
  const ui = await getTranslations('ui');

  const display = await displayState();
  /* One row per car, from the API: the same record the grid and the car page
     print, so a figure here cannot disagree with the car's own page. */
  /* The card's picture is resolved here, on the server, under the same gate the
     board used to apply in the browser: the render first, then the row's own
     catalogue picture, then the placeholder. The board is handed the finished
     photo and one boolean, never the display record. */
  const items = (await getAllVehicles()).map((v) => {
    const item = toCatalogueItem(v, display);
    return { ...item, photo: item.photo ?? vehiclePhoto(item, display) };
  });

  /* `?ids=` carries the selection, so the board's empty state is a link anyone can
     open and the review can point at it. No parameter at all keeps the page's own
     opening cars. */
  const initialIds = parseCompareIds(ids, (id) => items.some((item) => item.id === id));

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
        initialIds={initialIds}
        rendersDisplayed={isDisplayed(display, ASSET_VEHICLE_RENDERS)}
        labels={{
          selected: t.raw('selectedTemplate') as string,
          highlight: t('highlight'),
          clear: t('clear'),
          empty: t('empty'),
          add: t('addVehicle'),
          addHint: t('addHint'),
          addHintEmpty: t('addHintEmpty'),
          remove: t('remove'),
          upTo: t('upTo'),
          share: t('share'),
          print: t('print'),
          copied: t('copied'),
          best: t('best'),
          garage: t2('addGarage'),
          financed: t('financed'),
          actionNote: t('actionNote'),
          highlightHint: t('highlightHint'),
          byMaker: t.raw('byMaker') as string,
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
