import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import StudioConfigurator, { type StudioBuildLabels } from '@/components/studio/StudioConfigurator';
import type { StudioViewerLabels } from '@/components/StudioViewer';

/* The configurator (WP46, order 056).
 *
 * It is its own route rather than a mode of /studio because it is a working screen, not
 * the design replica: the studio page is the owner's approved design and it stays as it
 * is. Like the studio, this page is not indexed while the 3D assets are unlicensed
 * placeholders and the studio has not passed the owner's launch conditions. */

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'studioBuild' });
  return {
    title: t('title'),
    description: t('intro'),
    robots: { index: false, follow: false },
    alternates: {
      canonical: `/${locale}/studio/build`,
      languages: { ar: '/ar/studio/build', en: '/en/studio/build' },
    },
  };
}

export default async function StudioBuildPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('studio');
  const b = await getTranslations('studioBuild');

  const viewerLabels: StudioViewerLabels = {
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
    viewerLabel: b('viewerLabel'),
  };

  const labels: StudioBuildLabels = {
    title: b('title'),
    intro: b('intro'),
    viewerLabel: b('viewerLabel'),
    groups: {
      model: b('groups.model'),
      body: b('groups.body'),
      wheels: b('groups.wheels'),
      lighting: b('groups.lighting'),
      interior: b('groups.interior'),
      camera: b('groups.camera'),
    },
    modelNames: {
      coupe: t('coupe'),
      suv: t('suv'),
      test_sport_001: t('testSport'),
      test_suv_001: t('testSuv'),
    },
    paintNames: t.raw('paints') as Record<string, string>,
    interiorNames: b.raw('interiorNames') as Record<string, string>,
    wheelNames: {
      original: t('wheelOriginal'),
      aero: t('wheelAero'),
      spoke: t('wheelSpoke'),
    },
    lightingNames: { studio: t('envStudio'), outdoor: t('envOutdoor') },
    cameraNames: t.raw('presets.codes') as Record<string, string>,
    interiorShipped: b('interiorShipped'),
    exposureLabel: b('exposureLabel'),
    exposureValue: b.raw('exposureValue') as string,
    inside: b('inside'),
    outside: b('outside'),
    insideUnavailable: b('insideUnavailable'),
    featureState: { live: b('featureState.live'), blocked: b('featureState.blocked') },
    featuresTitle: b('featuresTitle'),
    featuresSummary: b('featuresSummary'),
    featureNames: b.raw('featureNames') as Record<string, string>,
    featureNotes: b.raw('featureNotes') as Record<string, string>,
    fieldNames: b.raw('fieldNames') as Record<string, string>,
    blockedTitle: b('blockedTitle'),
    blockedNote: b('blockedNote'),
    blockedNeeds: b.raw('blockedNeeds') as Record<string, string>,
    compare: {
      title: b('compare.title'),
      original: b('compare.original'),
      modified: b('compare.modified'),
      change: b('compare.change'),
      none: b('compare.none'),
      toggleOn: b('compare.toggleOn'),
      toggleOff: b('compare.toggleOff'),
    },
    render: {
      title: b('render.title'),
      label: b('render.label'),
      busy: b('render.busy'),
      download: b('render.download'),
      error: b('render.error'),
      tooLarge: b('render.tooLarge'),
      fileName: b('render.fileName'),
    },
    share: {
      title: b('share.title'),
      save: b('share.save'),
      saved: b('share.saved'),
      share: b('share.share'),
      copied: b('share.copied'),
      count: b.raw('share.count') as string,
      limitReached: b.raw('share.limitReached') as string,
      saveFailed: b('share.saveFailed'),
    },
    webglUnavailable: t('webglUnavailable'),
  };

  return <StudioConfigurator labels={labels} viewerLabels={viewerLabels} />;
}
