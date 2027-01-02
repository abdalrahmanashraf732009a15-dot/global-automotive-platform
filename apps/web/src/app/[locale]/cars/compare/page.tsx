import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';
import { getAllVehiclesResult } from '@/lib/catalog';
import { CompareBoard } from '@/components/CompareBoard';
import { displayState } from '@/lib/image-display-db';
import { ASSET_VEHICLE_RENDERS, isDisplayed } from '@/lib/image-display';
import PageShell from '@/components/PageShell';
import { parseCompareIds } from '@/lib/car-actions';
import { loadCompareDetails } from '@/lib/compare-item';
import { surfaceOpen } from '@/lib/surface-flags';
import { resolveSpecLabel, specLabel } from '@/lib/spec-labels';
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
     print, so a figure here cannot disagree with the car's own page. Only a
     thin picker row per car crosses to the browser now — id, year, make,
     model, trim — because the board asks /api/compare/details for a picked
     car's figures when it is picked. Serializing every car's full row, as
     this page used to, sent the whole catalogue to compare at most four. */
  let catalogueUnavailable = false;
  const catalogue = await getAllVehiclesResult().catch(() => {
    catalogueUnavailable = true;
    return { items: [], total: 0, capped: false };
  });
  const vehicles = catalogue.items;
  /* Two picker rows can read identically (same year, make, model and trim
     for two configurations). Only those rows carry the body/engine that
     tells them apart in the picker; every other row stays thin. The body
     prints its approved label, resolved here as compare-item resolves it. */
  const pickerKey = (v: (typeof vehicles)[number]) =>
    [v.year ?? '', v.make, v.model, v.trim ?? ''].join('|');
  const pickerCounts = new Map<string, number>();
  for (const v of vehicles)
    pickerCounts.set(pickerKey(v), (pickerCounts.get(pickerKey(v)) ?? 0) + 1);
  const picker = vehicles.map((v) => {
    const row: {
      id: string;
      year: number | null;
      make: string;
      model: string;
      trim: string | null;
      bodyStyle?: string;
      engineName?: string;
    } = { id: v.id, year: v.year, make: v.make, model: v.model, trim: v.trim };
    if ((pickerCounts.get(pickerKey(v)) ?? 0) > 1) {
      const body =
        v.bodyStyle == null
          ? null
          : (resolveSpecLabel(specLabel('body', v.bodyStyle, locale === 'ar' ? 'ar' : 'en'), ui)
              ?.text ?? v.bodyStyle);
      if (body) row.bodyStyle = body;
      if (v.engineName) row.engineName = v.engineName;
    }
    return row;
  });

  /* The cars the address asked for (`?ids=`, at most four) arrive with their
     details already rendered, fetched in parallel through the same server
     function the details endpoint uses. A failure here does not empty the
     board: the board asks the endpoint itself and shows its own loading and
     retry state on that slot. The presence of `?ids=` — even when every id
     is dead — is the visitor's selection, so the board must not seed over
     it from the stored tray. */
  const initialPicked = parseCompareIds(
    ids,
    picker.map((item) => item.id),
  );
  const initialItems = catalogueUnavailable
    ? []
    : await loadCompareDetails(initialPicked, {
        locale: locale === 'ar' ? 'ar' : 'en',
        display,
        translate: (key) => ui(key as Parameters<typeof ui>[0]),
      })
        .then((answer) => answer.items)
        .catch(() => []);

  /* "Popular comparisons": pairs the catalogue really carries, taken in catalogue
     order from makes that have more than one model. No pair is invented, and a
     make with a single model contributes nothing. */
  const popular: {
    a: { id: string; make: string; model: string };
    b: { id: string; make: string; model: string };
  }[] = [];
  const seenMake = new Set<string>();
  for (const a of picker) {
    if (popular.length >= 4) break;
    const key = a.make;
    if (seenMake.has(key)) continue;
    const b = picker.find((i) => i.make === key && i.model !== a.model && i.id !== a.id);
    if (!b) continue;
    seenMake.add(key);
    /* Names and ids only: the board fetches each car's details on pick. */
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
      {catalogue.capped ? (
        /* The picker holds only the first slice of the catalogue (the
           list walk's cap): say how much of it is here instead of letting
           every car past the cap look like it does not exist. */
        <p className="sect-note" role="status">
          {t('pickerCapped', { shown: vehicles.length, total: catalogue.total })}
        </p>
      ) : null}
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
          picker={picker}
          initialItems={initialItems}
          initialPicked={initialPicked}
          hasInitialIds={ids !== undefined}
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
            detailsLoading: t('detailsLoading'),
            detailsError: t('detailsError'),
            detailsRetry: t('detailsRetry'),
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
