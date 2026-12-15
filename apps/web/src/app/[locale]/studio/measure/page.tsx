import { getTranslations, setRequestLocale } from 'next-intl/server';
import MeasureRunner from '@/components/MeasureRunner';
import SwRegister from '@/components/SwRegister';
import PageShell from '@/components/PageShell';

// Deliberately not linked in the nav: this is the owner's measurement tool.
export default async function StudioMeasure({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('studioMeasure');
  return (
    <PageShell>
      <h1>{t('title')}</h1>
      {/* The head this page was built from, so a screenshot of it proves itself. */}
      <p style={{ margin: '0 0 12px', fontSize: 14 }}>
        {t('buildLabel')}:{' '}
        <code dir="ltr" data-build-sha>
          {process.env.NEXT_PUBLIC_GAP_BUILD_SHA ?? t('buildUnknown')}
        </code>
      </p>
      <SwRegister />
      <MeasureRunner
        labels={{
          title: t('title'),
          intro: t('intro'),
          running: t.raw('running'),
          done: t('done'),
          summaryTitle: t('summaryTitle'),
          copyJson: t('copyJson'),
          copied: t('copied'),
          line: t.raw('line'),
          deviceTitle: t('deviceTitle'),
          gpu: t('gpu'),
          dpr: t('dpr'),
          screen: t('screen'),
          battery: t('battery'),
          offlineNote: t('offlineNote'),
          lodNames: [t('lodHigh'), t('lodMedium'), t('lodLow')],
          webglUnavailable: t('webglUnavailable'),
          diagNoWebgl: t('diagNoWebgl'),
          diagRuntime: t('diagRuntime'),
          diagWebgl2: t('diagWebgl2'),
          diagWebgl: t('diagWebgl'),
          diagRenderer: t('diagRenderer'),
          diagVendor: t('diagVendor'),
          diagError: t('diagError'),
          diagDevice: t('diagDevice'),
          diagUa: t('diagUa'),
          diagScreen: t('diagScreen'),
          diagYes: t('diagYes'),
          diagNo: t('diagNo'),
          diagRetry: t('diagRetry'),
          buildLabel: t('buildLabel'),
          start: t('start'),
          preTitle: t('preTitle'),
        }}
      />
    </PageShell>
  );
}
