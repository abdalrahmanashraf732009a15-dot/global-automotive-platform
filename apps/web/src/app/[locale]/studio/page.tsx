import type { Metadata } from 'next';
import { preload } from 'react-dom';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { StudioApproved, type StudioCatalogLabels } from '@/components/StudioApproved';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'studio' });
  return {
    description: t('description'),
    robots: { index: false, follow: false },
    alternates: {
      canonical: `/${locale}/studio`,
      languages: { ar: '/ar/studio', en: '/en/studio' },
    },
  };
}

/**
 * Approved 3D Studio: full-screen section, categories in a bottom dock,
 * selected category details on the physical left, many options per
 * category, no car-photo strip. Entry without a car shows car selection
 * first; entry from a car page passes ?car= and opens directly. The real
 * three.js viewer remains at ?viewer=1.
 */
export default async function Studio({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ car?: string; model?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const t = await getTranslations('studio');
  const v = await getTranslations('vision');
  const keys = [
    'studioChooseTitle',
    'studioChooseLead',
    'studioExit',
    'studioSave',
    'studioSaved',
    'studioShare',
    'studioSummary',
    'studioCategoriesLabel',
    'studioCategoryChanged',
    'studioReset',
    'studioUndo',
    'studioRedo',
    'studioClose',
    'studioSearchOptions',
    'studioNoOptions',
    'studioOptionsCount',
    'studioChangeCar',
    'studioCoupe',
    'studioSuv',
    'studioMazda3',
    'studioMazdaCredit',
    'studioReady',
    'studioCatalogNote',
    'studioBrowseCatalog',
    'studioViewer3d',
    'studioBackToDesign',
    'studioResetSection',
    'studioCustomColor',
    'studioSummaryEmpty',
    'studioCopied',
    'studioEdit',
    'studioSaveFailed',
    'studioSavedDesigns',
    'studioSavedEmpty',
    'studioLoadDesign',
    'studioDeleteDesign',
    'studioSavedLoaded',
    'studioDesignLinkInvalid',
    'studioFinish',
    'studioFinishGloss',
    'studioFinishMetallic',
    'studioFinishPearl',
    'studioFinishSatin',
    'studioFinishMatte',
    'studioDownload',
    'studioFavourite',
    'studioFavourited',
    'studioCompare',
    'studioCompareTitle',
    'studioCompareDefault',
    'studioCompareCurrent',
    'studioViewDetails',
    'studioModelInfo',
    'studioTriangles',
    'studioFileSize',
    'studioLicence',
    'studioDrag360',
    'studioUnavailableTitle',
    'studioUnavailableBody',
    'studioTintOnlyNote',
    'studioEnvironmentNote',
    'studioExterior',
    'studioEngine',
    'studioSound',
    'studioDimensions',
    'studioNotAvailable',
    'studioEngineSoundNote',
    'studioSnapshotFailed',
    'studioQuickSpecs',
    'studioView360',
    'studioFrontView',
    'studioSideView',
    'studioRearView',
    'studioModelOnlyNote',
    'studioInfoToggle',
    'studioSaveListTooLarge',
    'studioBuildSaveFailed',
    'studioTools',
    'studioDockPrev',
    'studioDockNext',
    'studioCabinViews',
    'studioUnavailableBadge',
    'studioChooserMeta',
  ] as const;
  const labels = Object.fromEntries(keys.map((k) => [k, v(k)]));
  /* {limit} templates travel raw: the client replaces the placeholder with
     the real cap, so next-intl must not try to format them here. */
  labels.studioSaveLimitReached = v.raw('studioSaveLimitReached') as string;
  labels.studioSnapshotTooLarge = v.raw('studioSnapshotTooLarge') as string;
  const arStudio = await getTranslations({ locale: 'ar', namespace: 'studio' });
  const enStudio = await getTranslations({ locale: 'en', namespace: 'studio' });
  const requested = sp.car ?? sp.model;
  const car =
    requested === 'suv' || requested === 'mazda-3-hatchback'
      ? requested
      : requested
        ? 'coupe'
        : null;

  /* The Arabic chooser heading is the largest text on this route. Preloading
     its faces here (as on the car page) gives the browser them before first
     layout; the reserved mobile heights in globals.css alone still left a
     deterministic 0.112 CLS when Noto Kufi Arabic swapped in. */
  preload('/fonts/BarlowCondensed-700.woff2', {
    as: 'font',
    type: 'font/woff2',
    crossOrigin: 'anonymous',
  });
  if (locale === 'ar') {
    preload('/fonts/NotoKufiArabic.woff2', {
      as: 'font',
      type: 'font/woff2',
      crossOrigin: 'anonymous',
    });
  }

  return (
    <StudioApproved
      locale={locale}
      labels={labels}
      catalogLabels={{
        ar: arStudio.raw('approvedCatalog') as StudioCatalogLabels,
        en: enStudio.raw('approvedCatalog') as StudioCatalogLabels,
      }}
      car={car}
      viewerLabels={{
        model: t('model'),
        lod: t('lod'),
        coupe: t('coupe'),
        suv: t('suv'),
        mazda3: t('mazda3'),
        testSport: t('testSport'),
        testSuv: t('testSuv'),
        loading: t('loading'),
        loadFailed: t('loadFailed'),
        retry: t('retry'),
        wheelLoadFailed: t('wheelLoadFailed'),
        envFailed: t('envFailed'),
        noInterior: t('presets.noInterior'),
        stats: t('stats'),
        paint: t('paint'),
        paints: {
          red: t('paints.red'),
          blue: t('paints.blue'),
          yellow: t('paints.yellow'),
          green: t('paints.green'),
          silver: t('paints.silver'),
          matte: t('paints.matte'),
        },
        wheels: t('wheels'),
        wheelOriginal: t('wheelOriginal'),
        wheelAero: t('wheelAero'),
        wheelSpoke: t('wheelSpoke'),
        env: t('env'),
        envStudio: t('envStudio'),
        envOutdoor: t('envOutdoor'),
        quality: t('quality'),
        qAuto: t('qAuto'),
        qLow: t('qLow'),
        qMedium: t('qMedium'),
        qHigh: t('qHigh'),
        lodAuto: t('lodAuto'),
        active: t('active'),
        measureTitle: t('measureTitle'),
        copyJson: t('copyJson'),
        copyRow: t('copyRow'),
        copied: t('copied'),
        measuring: t('measuring'),
        canvasHint: t('canvasHint'),
        webglUnavailable: t('webglUnavailable'),
        contextLost: t('contextLost'),
        presetCodes: t.raw('presets.codes') as Record<string, string>,
        storedPresets: false,
        viewerLabel: t('launch.viewerLabel'),
      }}
    />
  );
}
