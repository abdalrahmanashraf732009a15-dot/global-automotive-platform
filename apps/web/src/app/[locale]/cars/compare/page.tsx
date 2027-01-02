import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getAllVehicles } from '@/lib/catalog';
import { toCatalogueItem } from '@/lib/catalogue-item';
import { CompareBoard } from '@/components/CompareBoard';
import { displayState } from '@/lib/image-display-db';
import { ASSET_VEHICLE_RENDERS, isDisplayed } from '@/lib/image-display';
import { vehiclePhoto } from '@/lib/vehicle-photos';
import PageShell from '@/components/PageShell';
import { parseCompareIds } from '@/lib/car-actions';
import { surfaceOpen } from '@/lib/surface-flags';
import { resolveSpecLabel, specLabel, type SpecKind } from '@/lib/spec-labels';
import { StateBlock } from '@/components/StateBlock';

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
  /* Not indexed: a comparison is a visitor's own selection, and the car
     page's compare button links here with that car already chosen. */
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
  const states = await getTranslations('states');

  const display = await displayState();
  /* One row per car, from the API: the same record the grid and the car page
     print, so a figure here cannot disagree with the car's own page. */
  /* The card's picture is resolved here, on the server, under the same gate the
     board used to apply in the browser: the render first, then the row's own
     catalogue picture, then the placeholder. The board is handed the finished
     photo and one boolean, never the display record. */
  /* Enum-ish values print their approved label, not the record's raw word:
     the board is a client component and cannot resolve message keys, so the
     page localizes body/segment/fuel/drivetrain here. Transmission stays the
     record's free text, per the spec-labels ruling. */
  const specText = (kind: SpecKind, value: string | null | undefined) =>
    value == null
      ? null
      : (resolveSpecLabel(specLabel(kind, value, locale === 'ar' ? 'ar' : 'en'), ui)?.text ??
        value);
  let catalogueUnavailable = false;
  const vehicles = await getAllVehicles().catch(() => {
    catalogueUnavailable = true;
    return [];
  });
  /* The board is a client component, so every row below is serialized into
     the page: the whole catalogue crosses to the browser in this prop. Null
     fields and the card-only image/illustrative/widthMm are stripped here —
     the board reads an absent field exactly as it read a null one — which
     roughly halves the per-row payload while the picker can still offer
     every car. Fetching a picked car's figures on demand would remove the
     rest, but needs a compare-details endpoint and its own failure states. */
  const items = vehicles.map((v) => {
    const item = toCatalogueItem(v, display);
    const localized = {
      ...item,
      bodyStyle: specText('body', item.bodyStyle),
      segment: specText('segment', item.segment),
      fuelType: specText('fuel', item.fuelType),
      electrification: specText('electrification', item.electrification),
      bodySubtype: specText('bodySubtype', item.bodySubtype),
      drivetrain: specText('drive', item.drivetrain),
      photo: item.photo ?? vehiclePhoto(item, display),
    };
    return Object.fromEntries(
      Object.entries(localized).filter(
        ([key, value]) =>
          value != null && key !== 'image' && key !== 'illustrative' && key !== 'widthMm',
      ),
    ) as typeof localized;
  });

  /* "Popular comparisons": pairs the catalogue really carries, taken in catalogue
     order from makes that have more than one model. No pair is invented, and a
     make with a single model contributes nothing. */
  const popular: {
    a: { id: string; make: string; model: string };
    b: { id: string; make: string; model: string };
  }[] = [];
  const seenMake = new Set<string>();
  for (const a of items) {
    if (popular.length >= 4) break;
    const key = a.make;
    if (seenMake.has(key)) continue;
    const b = items.find((i) => i.make === key && i.model !== a.model && i.id !== a.id);
    if (!b) continue;
    seenMake.add(key);
    /* Names and ids only: the full rows already travel in `items`. */
    popular.push({
      a: { id: a.id, make: a.make, model: a.model },
      b: { id: b.id, make: b.make, model: b.model },
    });
  }

  return (
    <PageShell>
      <nav className="crumb" aria-label={t('title')}>
        <Link href={`/${locale}`}>{t('crumbHome')}</Link>
        <span aria-hidden="true">/</span>
        <span>{t('title')}</span>
      </nav>
      <h1>{t('title')}</h1>
      <p className="page-lede">{t('lede')}</p>
      {catalogueUnavailable ? (
        <StateBlock
          kind="unavailable"
          title={states('unavailableTitle')}
          body={states('unavailableBody')}
          hint={states('unavailableHint')}
          actions={
            <Link className="btn primary" href={`/${locale}/cars/compare`}>
              {states('retry')}
            </Link>
          }
        />
      ) : (
        <CompareBoard
          locale={locale}
          items={items}
          initialPicked={parseCompareIds(
            ids,
            items.map((item) => item.id),
          )}
          popular={popular}
          rendersDisplayed={isDisplayed(display, ASSET_VEHICLE_RENDERS)}
          garageOpen={surfaceOpen('garage')}
          labels={{
            selected: t.raw('selectedTemplate') as string,
            highlight: t('highlight'),
            clear: t('clear'),
            empty: t('empty'),
            add: t('addVehicle'),
            addHint: t('addHint'),
            remove: t('remove'),
            upTo: t('upTo'),
            needTwo: t('needTwo'),
            noDifferences: t('noDifferences'),
            popular: t('popular'),
            share: t('share'),
            print: t('print'),
            copied: t('copied'),
            best: t('best'),
            garage: t2('addGarage'),
            financed: t('financed'),
            actionNote: t('actionNote'),
            financeNote: t('financeNote'),
            garageNote: t('garageCompareNote'),
            garageOpenNote: t2('garageOpenNote'),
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
              { label: t2('engine'), key: 'engineName' },
              { label: t2('power'), key: 'powerHp' },
              { label: t2('powerKw'), key: 'powerKw' },
              { label: t2('torque'), key: 'torqueNm' },
              { label: t2('displacement'), key: 'displacementCc' },
              { label: t2('cylinders'), key: 'cylinders' },
              { label: t2('fuel'), key: 'fuelType' },
              { label: t2('electrification'), key: 'electrification' },
              { label: t2('transmission'), key: 'transmission' },
              { label: t2('gears'), key: 'transmissionGears' },
              { label: t2('drivetrain'), key: 'drivetrain' },
              { label: ui('specZeroToHundred'), key: 'zeroToHundred' },
              { label: t2('topSpeed'), key: 'topSpeedKmh' },
              { label: t2('length'), key: 'lengthMm' },
              { label: t2('widthBody'), key: 'widthBodyMm' },
              { label: t2('widthMirrors'), key: 'widthWithMirrorsMm' },
              { label: t2('height'), key: 'heightMm' },
              { label: t2('wheelbase'), key: 'wheelbaseMm' },
              { label: t2('seats'), key: 'seats' },
              { label: t2('doors'), key: 'doors' },
              { label: t2('year'), key: 'year' },
              { label: t2('trim'), key: 'trim' },
              { label: t2('body'), key: 'bodyStyle' },
              { label: t2('bodySubtype'), key: 'bodySubtype' },
              { label: t2('segment'), key: 'segment' },
            ],
          }}
        />
      )}
    </PageShell>
  );
}
